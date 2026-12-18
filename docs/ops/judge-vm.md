# Judge VM

How to build (or rebuild) the Linux VM that runs the CMS Workers, the sandboxed compile-and-run processes that judge
Submissions. The API drives them directly over their RPC and they share our `fsobjects` table
([ADR 0007](../adr/0007-api-drives-cms-workers-over-rpc.md)). Nothing else from CMS runs: no contest database, no
EvaluationService, no web servers.

```
Windows host                                   Linux VM (judge)
┌──────────────────────────────┐               ┌────────────────────────────────┐
│ apps/api ── JSON over TCP ───┼──────────────▶│ cmsWorker 0 … n-1 (ports 26000+)│
│ Docker Postgres :5434 ◀──────┼── fsobjects ──┤   isolate sandboxes (cgroup v2)│
└──────────────────────────────┘               └────────────────────────────────┘
```

## 1. The VM

- A Linux VM on the developer's machine (Hyper-V, VirtualBox or VMware): **Ubuntu 24.04 LTS Server**, the release CMS
  v1.5.1 documents. Give it one vCPU per Worker plus one, 2 GB of RAM plus each Worker's largest memory limit, and a
  static address the Windows host can reach (a host-only or internal network; examples below use `192.168.56.10` for the
  VM and `192.168.56.1` for the Windows host).
- Ubuntu 24.04 boots with **cgroup v2** only, which isolate v2 needs. Check: `stat -fc %T /sys/fs/cgroup` prints
  `cgroup2fs`.
- Turn off what makes timing noisy, per isolate's guidelines: no swap (`sudo swapoff -a` and remove it from
  `/etc/fstab`), and no other heavy work on the VM.

## 2. CMS, pinned to v1.5.1

The API recognises a busy Worker by the text of its error, and that text, the job format and the language names all come
from CMS's source, so **CMS is pinned to the `v1.5.1` tag**. Upgrading CMS means re-checking this page and the judging
code in `apps/api` against the new version.

```bash
sudo apt-get update
sudo apt-get install -y build-essential openjdk-11-jdk-headless postgresql-client python3.12 python3.12-dev \
  python3.12-venv python3-pip cgroup-lite libcap-dev libpq-dev libcups2-dev libyaml-dev libffi-dev zip git
git clone --recursive --branch v1.5.1 https://github.com/cms-dev/cms.git ~/cms
cd ~/cms
sudo python3 prerequisites.py install   # builds and installs isolate (v2), creates the cmsuser group; answer Y
python3 -m venv ~/cms_venv
source ~/cms_venv/bin/activate
pip install -r requirements.txt
pip install .
```

Log out and back in so your user is in the `cmsuser` group (members may run `isolate` as root).

### Compilers

The four Classroom languages map to these CMS language names, which the API sends with each job:

| `Classroom.language` | CMS language name    | Needs                                   |
| -------------------- | -------------------- | --------------------------------------- |
| `C11`                | `C11 / gcc`          | `/usr/bin/gcc` (from `build-essential`) |
| `CPP17`              | `C++17 / g++`        | `/usr/bin/g++` (from `build-essential`) |
| `JAVA`               | `Java / JDK`         | `javac`, `java`, `jar` (OpenJDK 11)     |
| `PYTHON3`            | `Python 3 / CPython` | `python3` 3.12                          |

Check: `gcc --version && g++ --version && javac -version && python3 --version`.

### isolate on cgroup v2

```bash
isolate-check-environment          # fix every warning it prints, then run it again
isolate --cg --init && isolate --cg --cleanup   # should print a box path, then nothing
```

If `--cg --init` fails, isolate v2 has no master cgroup: enable the systemd unit isolate ships (`isolate.service`) and
retry. Run `isolate-check-environment` again after every kernel or VM settings change.

## 3. `cms.conf`

CMS v1.5.1 reads `config/cms.conf`, a JSON file (not TOML). Start from the sample and change only these keys:

```bash
cp config/cms.conf.sample config/cms.conf
```

```jsonc
// Our Postgres in Docker on the Windows host. Same database as apps/api's DATABASE_URL.
"database": "postgresql+psycopg2://postgres:postgres@192.168.56.1:5434/nextgen_grader",

"core_services": {
  // One Worker per process, one port each; the index is the shard number. Bind to the VM's own address so the API
  // host can reach them.
  "Worker": [["192.168.56.10", 26000], ["192.168.56.10", 26001], ["192.168.56.10", 26002]],
  // Leave the other services as in the sample: nothing starts them.
  …
},
"keep_sandbox": false
```

Then install the config where the scripts find it: `sudo cp config/cms.conf /usr/local/etc/cms.conf` (or keep it in
`~/cms/config/`, which CMS also reads when run from the checkout).

**Never run `cmsInitDB` against our database.** It would create CMS's whole contest schema. The Workers use only
`fsobjects`, which our migrations create with CMS's exact columns.

### Reaching the database from the VM

Docker publishes Postgres on port `5434` of every Windows interface, but Windows Firewall blocks it from other machines.
On Windows, in an elevated PowerShell, allow it from the VM's network only:

```powershell
New-NetFirewallRule -DisplayName "Postgres for judge VM" -Direction Inbound -Protocol TCP -LocalPort 5434 `
  -RemoteAddress 192.168.56.0/24 -Action Allow
```

Check from the VM:
`psql "postgresql://postgres:postgres@192.168.56.1:5434/nextgen_grader" -c "SELECT count(*) FROM fsobjects"`.

The Workers read test cases and sources from `fsobjects`, and write compiled executables and Sample outputs back to it
(new large objects), so their database user needs `SELECT` and `INSERT` on `fsobjects` and the right to create large
objects. The dev `postgres` user has both; a production setup should give the Workers their own role with only these.

## 4. Running the Workers

One process per entry in `core_services.Worker`, started by shard. A systemd template keeps them up:

```ini
# /etc/systemd/system/cms-worker@.service
[Unit]
Description=CMS Worker %i
After=network-online.target

[Service]
User=<your user>
ExecStart=/home/<your user>/cms_venv/bin/cmsWorker %i
Restart=always

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now cms-worker@0 cms-worker@1 cms-worker@2
journalctl -u cms-worker@0 -f     # a Worker tests the database connection first and exits if it fails
```

### Worker ports: API hosts only

The Worker RPC has **no authentication and no TLS**: anyone who reaches a port can run code in the sandbox and write to
`fsobjects`. Allow the ports from the API hosts only (here the Windows host):

```bash
sudo ufw default deny incoming
sudo ufw allow ssh
sudo ufw allow from 192.168.56.1 to any port 26000:26002 proto tcp
sudo ufw enable
```

### Telling the API

`apps/api` reads the Workers from `JUDGE_VMS`, one `host:firstPort:count` entry per VM, comma-separated:

```
JUDGE_VMS=192.168.56.10:26000:3
```

Adding a VM is another entry; adding Workers to this VM is more `cms.conf` entries, units and firewall ports, and a
larger count. The API checks `JUDGE_VMS` at startup and refuses to start on a malformed entry; unset, it judges nothing
and Submissions wait in the queue. `JUDGE_BATCH_SIZE` (default 1) sets how many test cases go in one job group.

## 5. Check: judge one file

Run after building the VM and after any change to it. It judges the seeded C++ A + B against its largest Hidden test
case by hand, without the API, using the RPC exactly as the API does.

1. On Windows, seed the database (`packages/prisma`): `bun src/seeds/problems.ts`.
2. On the VM, fetch the digests:

   ```bash
   export DB="postgresql://postgres:postgres@192.168.56.1:5434/nextgen_grader"
   SOURCE=$(psql "$DB" -Atc "SELECT digest FROM fsobjects WHERE description = 'seed: A + B accepted .cpp'")
   WRONG=$(psql "$DB" -Atc "SELECT digest FROM fsobjects WHERE description = 'seed: A + B wrong .cpp'")
   read INPUT OUTPUT < <(psql "$DB" -AtF ' ' -c "SELECT t.\"inputDigest\", t.\"outputDigest\" FROM \"Testcase\" t
     JOIN \"Problem\" p ON p.id = t.\"problemId\" JOIN \"Classroom\" c ON c.id = p.\"classroomId\"
     WHERE c.name = 'Judge Seed: C++' AND p.title = 'A + B' ORDER BY t.position DESC LIMIT 1")
   ```

3. Save this script as `~/judge-one-file.py` (standard library only):

   ```python
   """Compiles one source in fsobjects on a CMS Worker, then runs it on one test case."""
   import json
   import socket
   import sys

   host, port, source, input_digest, output_digest = sys.argv[1], int(sys.argv[2]), *sys.argv[3:6]


   def execute(job, request_id):
       """Sends one job group of one job; returns the job as the Worker sends it back."""
       request = {"__id": request_id, "__method": "execute_job_group",
                  "__data": {"job_group_dict": {"jobs": [job]}}}
       with socket.create_connection((host, port)) as connection:
           connection.sendall(json.dumps(request).encode("utf-8") + b"\r\n")
           response = json.loads(connection.makefile("rb").readline())
       if response["__error"]:
           sys.exit(response["__error"])
       return response["__data"]["jobs"][0]


   common = {"operation": None, "task_type": "Batch", "task_type_parameters": ["alone", ["", ""], "diff"],
             "language": "C++17 / g++", "multithreaded_sandbox": False, "managers": {}}
   compiled = execute({**common, "type": "compilation", "files": {"Main.%l": source}, "executables": {}}, "compile")
   print("compiled:", compiled["success"], compiled["compilation_success"], compiled["text"])
   if not compiled["compilation_success"]:
       sys.exit(1)
   evaluated = execute({**common, "type": "evaluation", "files": {}, "executables": compiled["executables"],
                        "input": input_digest, "output": output_digest, "time_limit": 1.0,
                        "memory_limit": 256 * 1024 * 1024, "get_output": True, "only_execution": False},
                       "evaluate")
   print("evaluated:", evaluated["success"], "outcome", evaluated["outcome"], evaluated["text"])
   print("stats:", evaluated["plus"])
   ```

4. Run it against Worker 0, with the accepted source, then the wrong one:

   ```bash
   python3 ~/judge-one-file.py 192.168.56.10 26000 "$SOURCE" "$INPUT" "$OUTPUT"
   python3 ~/judge-one-file.py 192.168.56.10 26000 "$WRONG" "$INPUT" "$OUTPUT"
   ```

**Pass:** both compile (`compiled: True True`); the accepted source prints `evaluated: True outcome 1.0`, the wrong one
(32-bit overflow on 10⁹ + 10⁹) `evaluated: True outcome 0.0`, each with an `execution_time` and `execution_memory` in
`stats`. Run the check from the Windows host as well (Python is enough) to prove the firewall lets the API through.

**Busy refusal:** start the accepted run against port 26000 twice at once (`… & … & wait`). If the second arrives while
the first holds the Worker, it exits with an error containing `Request received, but declined because of acquired lock`:
the text the API treats as "try the next Worker".

**Fail:** `success: False` means the sandbox itself failed: run `isolate-check-environment` and read
`journalctl -u cms-worker@0`. A database error at start-up means the VM cannot reach Postgres (section 3). A connection
refused or timed out from Windows means the Worker is down or the firewall blocks the port (section 4).

## 6. Judge e2e tests

`apps/api/test/judge.e2e-spec.ts` judges real files (each verdict, a Compile error, Java, a busy refusal) on the first
Worker in `JUDGE_VMS`. It is skipped, with a printed reason, when `JUDGE_VMS` is unset, so it never runs in CI.

The e2e suite uses its own database, `nextgen_grader_e2e`, rebuilt on every run, and the Worker reads the files the test
stores from whatever database its `cms.conf` names. So before running it, point that Worker's `"database"` at
`…:5434/nextgen_grader_e2e` and restart it (`sudo systemctl restart cms-worker@0`); point it back afterwards. Then, on
Windows:

```powershell
$env:JUDGE_VMS = "192.168.56.10:26000:1"; bun run --cwd apps/api test:e2e
```

The first job after the database is rebuilt may fail on the Worker's stale database connection; the API retries it, so
the test still passes.
