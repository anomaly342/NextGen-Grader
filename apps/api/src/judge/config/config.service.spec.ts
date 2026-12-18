import { JudgeConfigService } from './config.service';

describe('JudgeConfigService', () => {
  const savedEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...savedEnv };
  });

  it('lists one Worker per port of each VM in JUDGE_VMS', () => {
    process.env['JUDGE_VMS'] = '192.168.56.10:26000:3, judge2.local:27000:1';

    const actualWorkers = new JudgeConfigService().workers;

    expect(actualWorkers).toEqual([
      { host: '192.168.56.10', port: 26000 },
      { host: '192.168.56.10', port: 26001 },
      { host: '192.168.56.10', port: 26002 },
      { host: 'judge2.local', port: 27000 },
    ]);
  });

  it('has no Workers when JUDGE_VMS is not set', () => {
    delete process.env['JUDGE_VMS'];

    const actualWorkers = new JudgeConfigService().workers;

    expect(actualWorkers).toEqual([]);
  });

  it('has no Workers when JUDGE_VMS is empty', () => {
    process.env['JUDGE_VMS'] = '';

    const actualWorkers = new JudgeConfigService().workers;

    expect(actualWorkers).toEqual([]);
  });

  it('sends one test case per evaluation job group unless JUDGE_BATCH_SIZE says otherwise', () => {
    delete process.env['JUDGE_BATCH_SIZE'];

    const actualBatchSize = new JudgeConfigService().batchSize;

    expect(actualBatchSize).toBe(1);
  });

  it('sends JUDGE_BATCH_SIZE test cases per evaluation job group when set', () => {
    process.env['JUDGE_BATCH_SIZE'] = '4';

    const actualBatchSize = new JudgeConfigService().batchSize;

    expect(actualBatchSize).toBe(4);
  });

  it.each(['0', '2.5', 'two'])(
    'refuses to start on JUDGE_BATCH_SIZE=%p',
    (inputBatchSize) => {
      process.env['JUDGE_BATCH_SIZE'] = inputBatchSize;

      expect(() => new JudgeConfigService()).toThrow(/JUDGE_BATCH_SIZE/);
    },
  );

  it.each([
    ['a missing count', 'judge:26000'],
    ['an extra part', 'judge:26000:2:1'],
    ['a missing host', ':26000:2'],
    ['a port that is not a number', 'judge:abc:2'],
    ['a count of zero', 'judge:26000:0'],
    ['a fractional count', 'judge:26000:1.5'],
    ['a port past 65535', 'judge:65535:2'],
    ['an empty entry', 'judge:26000:1,'],
  ])('refuses to start on %s', (_, inputJudgeVms) => {
    process.env['JUDGE_VMS'] = inputJudgeVms;

    expect(() => new JudgeConfigService()).toThrow(/JUDGE_VMS/);
  });
});
