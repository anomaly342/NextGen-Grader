import request, { type Test } from 'supertest';
import type TestAgent from 'supertest/lib/agent';
import { PrismaService } from '@/prisma/prisma.service';
import { SessionsService } from '@/sessions/sessions.service';
import { createE2eApp } from './support/e2e-app.util';
import type { E2eApp } from './support/interfaces/e2e-app.interface';

const TEACHER_EMAIL = 'somsak.t@kmutnb.ac.th';
const PASSWORD = 'password123';

/** A Classroom body with only the required fields. */
const MINIMAL_CLASSROOM = {
  courseCode: '010123120',
  name: 'Programming Fundamentals',
  academicYear: 2569,
  semester: 'FIRST',
} as const;

describe('Classrooms (e2e)', () => {
  let e2e: E2eApp;

  /** A browser: keeps its own cookies. */
  const createDevice = (): TestAgent => request.agent(e2e.webHost);

  /** Runs the whole Google flow on `inputDevice` as `email`. */
  async function signInWithGoogle(
    inputDevice: TestAgent,
    email: string,
    name = 'Test User',
  ): Promise<void> {
    const code = `code-for-${email}-${Math.random()}`;
    e2e.google.registerCode(code, { email, name });
    const { body } = (await inputDevice
      .get('/api/auth/google')
      .expect(200)) as { body: { url: string } };
    const state = new URL(body.url).searchParams.get('state')!;
    await inputDevice
      .get('/api/auth/google/callback')
      .query({ code, state })
      .expect(302);
  }

  /** A signed-in Student device that finished Credential setup. */
  async function signInStudent(
    email: string,
    name?: string,
  ): Promise<TestAgent> {
    const device = createDevice();
    await signInWithGoogle(device, email, name);
    await device
      .post('/api/auth/setup')
      .send({
        username: email.split('@')[0].replace(/\W/g, '_').slice(0, 20),
        password: PASSWORD,
      })
      .expect(200);
    return device;
  }

  /**
   * A signed-in Teacher device. Roles only change by hand, so the Role is set
   * through Prisma and the Teacher signs in again to get it into the session.
   */
  async function signInTeacher(
    email: string,
    name?: string,
  ): Promise<TestAgent> {
    const device = await signInStudent(email, name);
    await e2e.app
      .get(PrismaService)
      .User.where({ email })
      .update({ role: 'TEACHER' });
    await signInWithGoogle(device, email, name);
    return device;
  }

  /** Creates a Classroom as `inputDevice` and returns its id. */
  async function createClassroom(
    inputDevice: TestAgent,
    body: object = MINIMAL_CLASSROOM,
  ): Promise<number> {
    const { body: actualBody } = (await inputDevice
      .post('/api/classrooms')
      .send(body)
      .expect(201)) as { body: { id: number } };
    return actualBody.id;
  }

  /** Waits for `pending` and checks it failed with `status` and error `code`. */
  async function expectErrorCode(
    pending: Test,
    status: number,
    code: string,
  ): Promise<void> {
    const actualResponse = await pending.expect(status);
    expect(actualResponse.body).toMatchObject({ code });
  }

  beforeAll(async () => {
    e2e = await createE2eApp();
  });

  beforeEach(async () => {
    await e2e.resetState();
  });

  afterAll(async () => {
    await e2e.close();
  });

  describe('POST /classrooms and GET /classrooms/:id', () => {
    it('a Teacher creates a Classroom with the defaults and opens it as its owner', async () => {
      // Given a Teacher
      const inputTeacher = await signInTeacher(TEACHER_EMAIL, 'Somsak T.');
      // When they create a Classroom with only the required fields
      const actualId = await createClassroom(inputTeacher, {
        ...MINIMAL_CLASSROOM,
        description: 'Intro to C++',
      });
      // Then opening it shows every field, the defaults, and them as the owner
      const { body: actualClassroom } = (await inputTeacher
        .get(`/api/classrooms/${actualId}`)
        .expect(200)) as { body: unknown };
      expect(actualClassroom).toMatchObject({
        id: actualId,
        courseCode: '010123120',
        name: 'Programming Fundamentals',
        description: 'Intro to C++',
        academicYear: 2569,
        semester: 'FIRST',
        language: 'CPP17',
        gradingMode: 'ALL_MANDATORY',
        mandatoryPoints: 15,
        optionalPoints: null,
        optionalTarget: null,
        closedAt: null,
        classroomTeachers: [
          {
            name: 'Somsak T.',
            email: TEACHER_EMAIL,
            avatarUrl: 'https://example.com/avatar.png',
            isOwner: true,
          },
        ],
      });
    });

    it('trims the course code and stores it uppercase', async () => {
      // Given a Teacher
      const inputTeacher = await signInTeacher(TEACHER_EMAIL);
      // When they create a Classroom with a padded lowercase course code of 20 characters
      const actualId = await createClassroom(inputTeacher, {
        ...MINIMAL_CLASSROOM,
        courseCode: '  cs101-lab-section-ab ',
      });
      // Then it is stored trimmed and uppercase
      const { body: actualClassroom } = (await inputTeacher
        .get(`/api/classrooms/${actualId}`)
        .expect(200)) as { body: unknown };
      expect(actualClassroom).toMatchObject({
        courseCode: 'CS101-LAB-SECTION-AB',
      });
    });

    it.each([
      ['blank', '   '],
      ['21 characters', 'A'.repeat(21)],
    ])('refuses a %s course code', async (_label, inputCourseCode) => {
      // Given a Teacher
      const inputTeacher = await signInTeacher(TEACHER_EMAIL);
      // When they create a Classroom with that course code
      // Then it is refused
      await inputTeacher
        .post('/api/classrooms')
        .send({ ...MINIMAL_CLASSROOM, courseCode: inputCourseCode })
        .expect(400);
    });

    it('keeps the language and grading settings it was created with', async () => {
      // Given a Teacher
      const inputTeacher = await signInTeacher(TEACHER_EMAIL);
      // When they create a Mandatory-and-bonus Classroom in Python 3
      const actualId = await createClassroom(inputTeacher, {
        ...MINIMAL_CLASSROOM,
        semester: 'SUMMER',
        language: 'PYTHON3',
        gradingMode: 'MANDATORY_AND_BONUS',
        mandatoryPoints: 20,
        optionalPoints: 5,
        optionalTarget: 300,
      });
      // Then opening it shows those settings
      const { body: actualClassroom } = (await inputTeacher
        .get(`/api/classrooms/${actualId}`)
        .expect(200)) as { body: unknown };
      expect(actualClassroom).toMatchObject({
        semester: 'SUMMER',
        language: 'PYTHON3',
        gradingMode: 'MANDATORY_AND_BONUS',
        mandatoryPoints: 20,
        optionalPoints: 5,
        optionalTarget: 300,
      });
    });

    it.each([
      [
        'Mandatory-and-optional with 0 Optional points',
        {
          gradingMode: 'MANDATORY_AND_OPTIONAL',
          optionalPoints: 0,
          optionalTarget: 300,
        },
      ],
      [
        'Mandatory-and-bonus with 0 Mandatory points',
        {
          gradingMode: 'MANDATORY_AND_BONUS',
          mandatoryPoints: 0,
          optionalPoints: 5,
          optionalTarget: 300,
        },
      ],
      ['an unknown language', { language: 'RUST' }],
      ['a null language', { language: null }],
      ['a null grading mode', { gradingMode: null }],
      ['null Mandatory points', { mandatoryPoints: null }],
      ['a blank name', { name: '   ' }],
    ])('refuses %s', async (_label, inputSettings) => {
      // Given a Teacher
      const inputTeacher = await signInTeacher(TEACHER_EMAIL);
      // When they create a Classroom with those settings
      // Then it is refused
      await inputTeacher
        .post('/api/classrooms')
        .send({ ...MINIMAL_CLASSROOM, ...inputSettings })
        .expect(400);
    });

    it.each([
      ['All-mandatory with Optional points', { optionalPoints: 5 }],
      ['All-mandatory with an Optional target', { optionalTarget: 300 }],
      [
        'Mandatory-and-optional without an Optional target',
        { gradingMode: 'MANDATORY_AND_OPTIONAL', optionalPoints: 5 },
      ],
      [
        'Mandatory-and-bonus without Optional points',
        { gradingMode: 'MANDATORY_AND_BONUS', optionalTarget: 300 },
      ],
    ])(
      'refuses %s with GRADING_SETTINGS_INVALID',
      async (_label, inputSettings) => {
        // Given a Teacher
        const inputTeacher = await signInTeacher(TEACHER_EMAIL);
        // When they create a Classroom whose settings do not fit its grading mode
        // Then it is refused with the grading-settings code
        await expectErrorCode(
          inputTeacher
            .post('/api/classrooms')
            .send({ ...MINIMAL_CLASSROOM, ...inputSettings }),
          400,
          'GRADING_SETTINGS_INVALID',
        );
      },
    );

    it('lets two Classrooms share a course code and term', async () => {
      // Given a Teacher with a Classroom
      const inputTeacher = await signInTeacher(TEACHER_EMAIL);
      const actualFirstId = await createClassroom(inputTeacher);
      // When they create another with the same course code and term
      const actualSecondId = await createClassroom(inputTeacher);
      // Then both exist
      expect(actualSecondId).not.toBe(actualFirstId);
      await inputTeacher.get(`/api/classrooms/${actualFirstId}`).expect(200);
      await inputTeacher.get(`/api/classrooms/${actualSecondId}`).expect(200);
    });
  });

  describe('access', () => {
    it('a Student creating a Classroom gets 403 FORBIDDEN, not Nest’s default body', async () => {
      // Given a Student
      const inputStudent = await signInStudent(
        's6601012345678@email.kmutnb.ac.th',
      );
      // When they try to create a Classroom
      const actualResponse = await inputStudent
        .post('/api/classrooms')
        .send(MINIMAL_CLASSROOM)
        .expect(403);
      // Then the body carries the FORBIDDEN code
      expect(actualResponse.body).toEqual({
        code: 'FORBIDDEN',
        message: expect.any(String) as unknown,
      });
    });

    it('a Teacher who is not a ClassroomTeacher and a Student get the same 404 as for a missing Classroom', async () => {
      // Given a Classroom, another Teacher and a Student
      const inputOwner = await signInTeacher(TEACHER_EMAIL);
      const inputId = await createClassroom(inputOwner);
      const inputOutsider = await signInTeacher('other.t@kmutnb.ac.th');
      const inputStudent = await signInStudent(
        's6601012345678@email.kmutnb.ac.th',
      );
      // When each opens it, and the owner opens a Classroom that does not exist
      const actualMissing = await inputOwner
        .get(`/api/classrooms/${inputId + 1}`)
        .expect(404);
      const actualOutsider = await inputOutsider
        .get(`/api/classrooms/${inputId}`)
        .expect(404);
      const actualStudent = await inputStudent
        .get(`/api/classrooms/${inputId}`)
        .expect(404);
      // Then all three answers are the same CLASSROOM_NOT_FOUND
      expect(actualMissing.body).toMatchObject({ code: 'CLASSROOM_NOT_FOUND' });
      expect(actualOutsider.body).toEqual(actualMissing.body);
      expect(actualStudent.body).toEqual(actualMissing.body);
    });

    it('answers 401 NOT_SIGNED_IN without a session, with the same body as the session guard', async () => {
      // Given a device with no session
      const inputDevice = createDevice();
      // When it calls a classroom route and a session-guarded auth route
      const actualClassroomResponse = await inputDevice
        .post('/api/classrooms')
        .send(MINIMAL_CLASSROOM)
        .expect(401);
      const actualAuthResponse = await inputDevice
        .get('/api/auth/me')
        .expect(401);
      // Then both bodies are the same NOT_SIGNED_IN
      expect(actualClassroomResponse.body).toMatchObject({
        code: 'NOT_SIGNED_IN',
      });
      expect(actualClassroomResponse.body).toEqual(actualAuthResponse.body);
    });

    it('a User who has not finished Credential setup gets CREDENTIAL_SETUP_REQUIRED', async () => {
      // Given a User signed in with Google who has not set a username and password
      const inputDevice = createDevice();
      await signInWithGoogle(inputDevice, 's6601012345678@email.kmutnb.ac.th');
      // When they call classroom routes
      // Then each sends them to Credential setup
      await expectErrorCode(
        inputDevice.post('/api/classrooms').send(MINIMAL_CLASSROOM),
        403,
        'CREDENTIAL_SETUP_REQUIRED',
      );
      await expectErrorCode(
        inputDevice.get('/api/classrooms/1'),
        403,
        'CREDENTIAL_SETUP_REQUIRED',
      );
    });

    it('treats an Examinee session as not signed in', async () => {
      // Given an Examinee session stored behind ngg.sid
      const cookieId = await e2e.app.get(SessionsService).createSession({
        kind: 'EXAMINEE',
        id: 7,
        user: {
          id: 7,
          email: 's6601012345678@email.kmutnb.ac.th',
          name: 'Examinee',
          avatarUrl: '',
          role: 'TEACHER',
        },
        credentialsSetAt: new Date(),
        startedBy: 'PASSWORD',
        lastLoginAt: null,
      });
      // When it opens a Classroom
      // Then it is refused as not signed in
      await expectErrorCode(
        request(e2e.webHost)
          .get('/api/classrooms/1')
          .set('Cookie', `ngg.sid=${cookieId}`),
        401,
        'NOT_SIGNED_IN',
      );
    });
  });
});
