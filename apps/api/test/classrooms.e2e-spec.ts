import { db } from '@repo/prisma';
import request, { type Response, type Test } from 'supertest';
import type TestAgent from 'supertest/lib/agent';
import { PrismaService } from '@/prisma/prisma.service';
import { SessionsService } from '@/sessions/sessions.service';
import { assignProblem } from './support/assign-problem.util';
import { createClassroom } from './support/create-classroom.util';
import { createProblem } from './support/create-problem.util';
import { createSection } from './support/create-section.util';
import { createSubmission } from './support/create-submission.util';
import { createE2eApp } from './support/e2e-app.util';
import { MINIMAL_CLASSROOM } from './support/e2e-data.constants';
import { expectErrorCode } from './support/expect-error-code.util';
import { getSubmission } from './support/get-submission.util';
import { getUserId } from './support/get-user-id.util';
import type { E2eApp } from './support/interfaces';
import { setUpClassroom } from './support/set-up-classroom.util';
import { signInClassroomTeacher } from './support/sign-in-classroom-teacher.util';
import { signInStudent } from './support/sign-in-student.util';
import { signInTeacher } from './support/sign-in-teacher.util';
import { signInWithGoogle } from './support/sign-in-with-google.util';
import { storeText } from './support/store-text.util';

const TEACHER_EMAIL = 'somsak.t@kmutnb.ac.th';

/** A Classroom body whose grading mode uses every grading setting. */
const BONUS_CLASSROOM = {
  ...MINIMAL_CLASSROOM,
  gradingMode: 'MANDATORY_AND_BONUS',
  mandatoryPoints: 20,
  optionalPoints: 5,
  optionalTarget: 300,
} as const;

/** Long enough for a request to reach the row lock it has to wait for. */
const LOCK_WAIT_MS = 500;

/** The edit that switches a Classroom to All-mandatory. */
const ALL_MANDATORY_SETTINGS = {
  gradingMode: 'ALL_MANDATORY',
  optionalPoints: null,
  optionalTarget: null,
} as const;

describe('Classrooms (e2e)', () => {
  let e2e: E2eApp;

  /** A browser: keeps its own cookies. */
  const createDevice = (): TestAgent => request.agent(e2e.webHost);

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
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL, 'Somsak T.');
      // When they create a Classroom with only the required fields
      const actualId = await createClassroom(inputTeacher, {
        ...MINIMAL_CLASSROOM,
        description: 'Intro to C++',
      });
      // Then opening it shows every field, the defaults, and them as the owner
      const { body: actualClassroom } = (await inputTeacher
        .get(`/api/classrooms/${actualId}`)
        .expect(200)) as { body: unknown };
      const { body: actualUser } = (await inputTeacher
        .get('/api/auth/me')
        .expect(200)) as { body: { id: number } };
      expect(actualClassroom).toMatchObject({
        id: actualId,
        ownerId: actualUser.id,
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
            userId: actualUser.id,
            name: 'Somsak T.',
            email: TEACHER_EMAIL,
            avatarUrl: 'https://example.com/avatar.png',
          },
        ],
      });
    });

    it('trims the course code and stores it uppercase', async () => {
      // Given a Teacher
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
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
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      // When they create a Classroom with that course code
      // Then it is refused
      await inputTeacher
        .post('/api/classrooms')
        .send({ ...MINIMAL_CLASSROOM, courseCode: inputCourseCode })
        .expect(400);
    });

    it('keeps the language and grading settings it was created with', async () => {
      // Given a Teacher
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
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
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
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
        const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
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
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const actualFirstId = await createClassroom(inputTeacher);
      // When they create another with the same course code and term
      const actualSecondId = await createClassroom(inputTeacher);
      // Then both exist
      expect(actualSecondId).not.toBe(actualFirstId);
      await inputTeacher.get(`/api/classrooms/${actualFirstId}`).expect(200);
      await inputTeacher.get(`/api/classrooms/${actualSecondId}`).expect(200);
    });
  });

  describe('PATCH /classrooms/:id', () => {
    it('a ClassroomTeacher edits the fields they send and the rest stay unchanged', async () => {
      // Given a Classroom with a description
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher, {
        ...MINIMAL_CLASSROOM,
        description: 'Intro to C++',
      });
      // When its ClassroomTeacher edits only the course code and semester
      await inputTeacher
        .patch(`/api/classrooms/${inputId}`)
        .send({ courseCode: ' cs101 ', semester: 'SECOND' })
        .expect(200);
      // Then only those changed, the course code trimmed and uppercase
      const { body: actualClassroom } = (await inputTeacher
        .get(`/api/classrooms/${inputId}`)
        .expect(200)) as { body: unknown };
      expect(actualClassroom).toMatchObject({
        courseCode: 'CS101',
        name: 'Programming Fundamentals',
        description: 'Intro to C++',
        academicYear: 2569,
        semester: 'SECOND',
        language: 'CPP17',
        gradingMode: 'ALL_MANDATORY',
        mandatoryPoints: 15,
      });
    });

    it('edits every editable field at once', async () => {
      // Given an All-mandatory Classroom
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher);
      // When its ClassroomTeacher changes every field
      const inputEdit = {
        courseCode: 'CS102',
        name: 'Data Structures',
        description: 'Lists and trees',
        academicYear: 2570,
        semester: 'SUMMER',
        gradingMode: 'MANDATORY_AND_OPTIONAL',
        mandatoryPoints: 20,
        optionalPoints: 10,
        optionalTarget: 500,
      };
      await inputTeacher
        .patch(`/api/classrooms/${inputId}`)
        .send(inputEdit)
        .expect(200);
      const { body: actualClassroom } = (await inputTeacher
        .get(`/api/classrooms/${inputId}`)
        .expect(200)) as { body: unknown };
      // Then they all changed
      expect(actualClassroom).toMatchObject(inputEdit);
    });

    it('changes nothing when sent without a body', async () => {
      // Given a Classroom
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher);
      // When its ClassroomTeacher sends an edit with no body
      await inputTeacher.patch(`/api/classrooms/${inputId}`).expect(200);
      const { body: actualClassroom } = (await inputTeacher
        .get(`/api/classrooms/${inputId}`)
        .expect(200)) as { body: unknown };
      // Then the Classroom is unchanged
      expect(actualClassroom).toMatchObject(MINIMAL_CLASSROOM);
    });

    it('null clears the description', async () => {
      // Given a Classroom with a description
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher, {
        ...MINIMAL_CLASSROOM,
        description: 'Intro to C++',
      });
      // When its ClassroomTeacher sends null for it
      await inputTeacher
        .patch(`/api/classrooms/${inputId}`)
        .send({ description: null })
        .expect(200);
      const { body: actualClassroom } = (await inputTeacher
        .get(`/api/classrooms/${inputId}`)
        .expect(200)) as { body: unknown };
      // Then the description is gone
      expect(actualClassroom).toMatchObject({ description: null });
    });

    it.each([
      'courseCode',
      'name',
      'academicYear',
      'semester',
      'gradingMode',
      'mandatoryPoints',
    ])('refuses null for %s', async (inputField) => {
      // Given a Classroom
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher);
      // When its ClassroomTeacher sends null for a required field
      // Then it is refused
      await inputTeacher
        .patch(`/api/classrooms/${inputId}`)
        .send({ [inputField]: null })
        .expect(400);
    });

    it('refuses the language and keeps the one it was created with', async () => {
      // Given a C++17 Classroom
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher);
      // When its ClassroomTeacher sends a language
      await inputTeacher
        .patch(`/api/classrooms/${inputId}`)
        .send({ name: 'Renamed', language: 'PYTHON3' })
        .expect(400);
      // Then nothing changed
      const { body: actualClassroom } = (await inputTeacher
        .get(`/api/classrooms/${inputId}`)
        .expect(200)) as { body: unknown };
      expect(actualClassroom).toMatchObject({
        name: 'Programming Fundamentals',
        language: 'CPP17',
      });
    });

    it.each([
      ['only an Optional target', { optionalTarget: 300 }],
      ['only Optional points', { optionalPoints: 5 }],
      [
        'a switch to Mandatory-and-optional without the Optional target',
        { gradingMode: 'MANDATORY_AND_OPTIONAL', optionalPoints: 5 },
      ],
    ])(
      'refuses %s on an All-mandatory Classroom and changes nothing',
      async (_label, inputSettings) => {
        // Given an All-mandatory Classroom
        const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
        const inputId = await createClassroom(inputTeacher);
        // When its ClassroomTeacher sends settings that do not fit once merged
        await expectErrorCode(
          inputTeacher
            .patch(`/api/classrooms/${inputId}`)
            .send({ name: 'Renamed', ...inputSettings }),
          400,
          'GRADING_SETTINGS_INVALID',
        );
        // Then nothing changed
        const { body: actualClassroom } = (await inputTeacher
          .get(`/api/classrooms/${inputId}`)
          .expect(200)) as { body: unknown };
        expect(actualClassroom).toMatchObject({
          name: 'Programming Fundamentals',
          gradingMode: 'ALL_MANDATORY',
          optionalPoints: null,
          optionalTarget: null,
        });
      },
    );

    it('merges one grading setting with the current ones', async () => {
      // Given a Mandatory-and-bonus Classroom
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher, BONUS_CLASSROOM);
      // When its ClassroomTeacher changes only the Optional target
      await inputTeacher
        .patch(`/api/classrooms/${inputId}`)
        .send({ optionalTarget: 400 })
        .expect(200);
      const { body: actualClassroom } = (await inputTeacher
        .get(`/api/classrooms/${inputId}`)
        .expect(200)) as { body: unknown };
      // Then the other settings stay
      expect(actualClassroom).toMatchObject({
        gradingMode: 'MANDATORY_AND_BONUS',
        mandatoryPoints: 20,
        optionalPoints: 5,
        optionalTarget: 400,
      });
    });

    it('switching to All-mandatory needs the optional fields cleared', async () => {
      // Given a Mandatory-and-bonus Classroom
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher, BONUS_CLASSROOM);
      // When its ClassroomTeacher switches only the mode
      // Then it is refused
      await expectErrorCode(
        inputTeacher
          .patch(`/api/classrooms/${inputId}`)
          .send({ gradingMode: 'ALL_MANDATORY' }),
        400,
        'GRADING_SETTINGS_INVALID',
      );
      // When they also clear the optional fields
      await inputTeacher
        .patch(`/api/classrooms/${inputId}`)
        .send(ALL_MANDATORY_SETTINGS)
        .expect(200);
      const { body: actualClassroom } = (await inputTeacher
        .get(`/api/classrooms/${inputId}`)
        .expect(200)) as { body: unknown };
      // Then it is accepted
      expect(actualClassroom).toMatchObject({
        gradingMode: 'ALL_MANDATORY',
        mandatoryPoints: 20,
        optionalPoints: null,
        optionalTarget: null,
      });
    });

    it('refuses a switch to All-mandatory while Optional Problems are assigned, says how many, and changes nothing', async () => {
      // Given a Mandatory-and-bonus Classroom with one Problem Optional in both
      // Sections, not open yet in the second, and another one Mandatory
      const { teacher, classroomId, sections } = await setUpClassroom(
        e2e,
        BONUS_CLASSROOM,
        2,
      );
      const inputOptional = await createProblem(e2e, classroomId, 'A + B');
      const inputMandatory = await createProblem(e2e, classroomId, 'A - B');
      await assignProblem(e2e, classroomId, sections[0], inputOptional.id, {
        problemKind: 'OPTIONAL',
      });
      await assignProblem(e2e, classroomId, sections[1], inputOptional.id, {
        problemKind: 'OPTIONAL',
        opensAt: new Date('2026-12-01T00:00:00.000Z'),
      });
      await assignProblem(e2e, classroomId, sections[0], inputMandatory.id);
      // When its ClassroomTeacher switches to All-mandatory
      const { body: actualError } = (await teacher
        .patch(`/api/classrooms/${classroomId}`)
        .send({ name: 'Renamed', ...ALL_MANDATORY_SETTINGS })
        .expect(409)) as { body: unknown };
      // Then the answer counts the two Optional assignments
      expect(actualError).toMatchObject({
        code: 'OPTIONAL_PROBLEMS_ASSIGNED',
        optionalAssignmentCount: 2,
      });
      // And nothing changed
      const { body: actualClassroom } = (await teacher
        .get(`/api/classrooms/${classroomId}`)
        .expect(200)) as { body: unknown };
      expect(actualClassroom).toMatchObject({
        name: 'Programming Fundamentals',
        gradingMode: 'MANDATORY_AND_BONUS',
        mandatoryPoints: 20,
        optionalPoints: 5,
        optionalTarget: 300,
      });
    });

    it('switches to All-mandatory once no Optional assignment is left, whatever another Classroom has', async () => {
      // Given a Mandatory-and-bonus Classroom with a Mandatory Problem, whose
      // only Optional one was unassigned, and another Classroom of the same
      // Teacher with an Optional one
      const { teacher, classroomId, sections } = await setUpClassroom(
        e2e,
        BONUS_CLASSROOM,
      );
      const inputProblem = await createProblem(e2e, classroomId, 'A + B');
      await assignProblem(e2e, classroomId, sections[0], inputProblem.id);
      const inputRemoved = await createProblem(e2e, classroomId, 'A * B');
      await assignProblem(e2e, classroomId, sections[0], inputRemoved.id, {
        problemKind: 'OPTIONAL',
      });
      await e2e.app
        .get(PrismaService)
        .SectionProblem.where({ problemId: inputRemoved.id })
        .delete();
      const inputOtherId = await createClassroom(teacher, BONUS_CLASSROOM);
      const inputOtherSection = await createSection(teacher, inputOtherId);
      const inputOther = await createProblem(e2e, inputOtherId, 'A - B');
      await assignProblem(e2e, inputOtherId, inputOtherSection, inputOther.id, {
        problemKind: 'OPTIONAL',
      });
      // When its ClassroomTeacher switches to All-mandatory
      await teacher
        .patch(`/api/classrooms/${classroomId}`)
        .send(ALL_MANDATORY_SETTINGS)
        .expect(200);
      // Then it is All-mandatory
      const { body: actualClassroom } = (await teacher
        .get(`/api/classrooms/${classroomId}`)
        .expect(200)) as { body: unknown };
      expect(actualClassroom).toMatchObject(ALL_MANDATORY_SETTINGS);
    });

    it('saves any other edit while Optional Problems are assigned', async () => {
      // Given a Mandatory-and-bonus Classroom with an Optional Problem
      const { teacher, classroomId, sections } = await setUpClassroom(
        e2e,
        BONUS_CLASSROOM,
      );
      const inputProblem = await createProblem(e2e, classroomId, 'A + B');
      await assignProblem(e2e, classroomId, sections[0], inputProblem.id, {
        problemKind: 'OPTIONAL',
      });
      // When its ClassroomTeacher renames it and switches to Mandatory-and-optional
      const inputEdit = {
        name: 'Renamed',
        gradingMode: 'MANDATORY_AND_OPTIONAL',
        optionalTarget: 400,
      };
      await teacher
        .patch(`/api/classrooms/${classroomId}`)
        .send(inputEdit)
        .expect(200);
      // Then the edit is saved
      const { body: actualClassroom } = (await teacher
        .get(`/api/classrooms/${classroomId}`)
        .expect(200)) as { body: unknown };
      expect(actualClassroom).toMatchObject(inputEdit);
    });

    it('counts an Optional assignment saved while the switch waits for the Classroom', async () => {
      // Given a Mandatory-and-bonus Classroom without Optional assignments
      const { teacher, classroomId, sections } = await setUpClassroom(
        e2e,
        BONUS_CLASSROOM,
      );
      const inputProblem = await createProblem(e2e, classroomId, 'A + B');
      // When a request that locked the Classroom assigns a Problem as Optional
      // while its ClassroomTeacher switches to All-mandatory
      const { inputSwitch } = await db.transaction(async (tx) => {
        await tx.orm.public.Classroom.where({ id: classroomId })
          .select('id')
          .forNoKeyUpdate()
          .first();
        await tx.orm.public.SectionProblem.create({
          classroomId,
          sectionId: sections[0].id,
          problemId: inputProblem.id,
          problemKind: 'OPTIONAL',
          position: 1,
          opensAt: new Date('2026-10-01T00:00:00.000Z'),
        });
        // `.then` sends the request now; without it supertest waits for the `await`.
        const inputSwitch = teacher
          .patch(`/api/classrooms/${classroomId}`)
          .send(ALL_MANDATORY_SETTINGS)
          .then((response) => response);
        await new Promise((resolve) => setTimeout(resolve, LOCK_WAIT_MS));
        // In an object, because the transaction would wait for a bare promise.
        return { inputSwitch };
      });
      const actualResponse = await inputSwitch;
      // Then the switch is refused
      expect(actualResponse.status).toBe(409);
      expect(actualResponse.body).toMatchObject({
        code: 'OPTIONAL_PROBLEMS_ASSIGNED',
        optionalAssignmentCount: 1,
      });
    });

    it('two concurrent edits cannot combine into settings that do not fit', async () => {
      // Given a Mandatory-and-bonus Classroom
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher, BONUS_CLASSROOM);
      // When one edit switches to All-mandatory while others set Optional points
      await Promise.all([
        ...[6, 7, 8, 9].map((optionalPoints) =>
          inputTeacher
            .patch(`/api/classrooms/${inputId}`)
            .send({ optionalPoints }),
        ),
        inputTeacher
          .patch(`/api/classrooms/${inputId}`)
          .send(ALL_MANDATORY_SETTINGS),
        ...[10, 11, 12, 13].map((optionalPoints) =>
          inputTeacher
            .patch(`/api/classrooms/${inputId}`)
            .send({ optionalPoints }),
        ),
      ]);
      // Then the Classroom is All-mandatory with no optional fields
      const { body: actualClassroom } = (await inputTeacher
        .get(`/api/classrooms/${inputId}`)
        .expect(200)) as { body: unknown };
      expect(actualClassroom).toMatchObject({
        gradingMode: 'ALL_MANDATORY',
        optionalPoints: null,
        optionalTarget: null,
      });
    });

    it('editing: an outsider Teacher gets 404, a Student 403, and nothing changes', async () => {
      // Given a Classroom, a Teacher who is not its ClassroomTeacher and a Student
      const inputOwner = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputOwner);
      const inputOutsider = await signInTeacher(e2e, 'other.t@kmutnb.ac.th');
      const inputStudent = await signInStudent(
        e2e,
        's6601012345678@email.kmutnb.ac.th',
      );
      // When each calls it
      // Then the Teacher gets the same 404 as for a missing Classroom
      await expectErrorCode(
        inputOutsider
          .patch(`/api/classrooms/${inputId}`)
          .send({ name: 'Taken over' }),
        404,
        'CLASSROOM_NOT_FOUND',
      );
      // And the Student is refused by Role
      await expectErrorCode(
        inputStudent
          .patch(`/api/classrooms/${inputId}`)
          .send({ name: 'Taken over' }),
        403,
        'FORBIDDEN',
      );
      // And nothing changed
      const { body: actualClassroom } = (await inputOwner
        .get(`/api/classrooms/${inputId}`)
        .expect(200)) as { body: unknown };
      expect(actualClassroom).toMatchObject({
        name: 'Programming Fundamentals',
      });
    });
  });

  describe('POST /classrooms/:id/close and /reopen', () => {
    it('closes at the server time, and closing again keeps that time', async () => {
      // Given a Classroom
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher);
      // When its ClassroomTeacher closes it, and again an hour later
      await inputTeacher.post(`/api/classrooms/${inputId}/close`).expect(200);
      const { body: actualClosed } = (await inputTeacher
        .get(`/api/classrooms/${inputId}`)
        .expect(200)) as { body: unknown };
      e2e.clock.advance(60 * 60 * 1000);
      await inputTeacher.post(`/api/classrooms/${inputId}/close`).expect(200);
      // Then it shows as closed since the first time
      const { body: actualClassroom } = (await inputTeacher
        .get(`/api/classrooms/${inputId}`)
        .expect(200)) as { body: unknown };
      const expectedClosed = { closedAt: '2026-11-01T09:00:00.000Z' };
      expect(actualClosed).toMatchObject(expectedClosed);
      expect(actualClassroom).toMatchObject(expectedClosed);
    });

    it('reopens, and reopening again is harmless', async () => {
      // Given a closed Classroom
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher);
      await inputTeacher.post(`/api/classrooms/${inputId}/close`).expect(200);
      // When its ClassroomTeacher reopens it twice
      await inputTeacher.post(`/api/classrooms/${inputId}/reopen`).expect(200);
      const { body: actualFirst } = (await inputTeacher
        .get(`/api/classrooms/${inputId}`)
        .expect(200)) as { body: unknown };
      await inputTeacher.post(`/api/classrooms/${inputId}/reopen`).expect(200);
      const { body: actualSecond } = (await inputTeacher
        .get(`/api/classrooms/${inputId}`)
        .expect(200)) as { body: unknown };
      // Then it is open
      expect(actualFirst).toMatchObject({ closedAt: null });
      expect(actualSecond).toMatchObject({ closedAt: null });
    });

    it('a closed Classroom can still be edited and stays closed', async () => {
      // Given a closed Classroom
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher);
      await inputTeacher.post(`/api/classrooms/${inputId}/close`).expect(200);
      // When its ClassroomTeacher edits it
      await inputTeacher
        .patch(`/api/classrooms/${inputId}`)
        .send({ name: 'Renamed' })
        .expect(200);
      const { body: actualClassroom } = (await inputTeacher
        .get(`/api/classrooms/${inputId}`)
        .expect(200)) as { body: unknown };
      // Then the edit is saved and it is still closed
      expect(actualClassroom).toMatchObject({
        name: 'Renamed',
        closedAt: '2026-11-01T09:00:00.000Z',
      });
    });

    it('closing or reopening: an outsider Teacher gets 404, a Student 403, and nothing changes', async () => {
      // Given a Classroom, a Teacher who is not its ClassroomTeacher and a Student
      const inputOwner = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputOwner);
      const inputOutsider = await signInTeacher(e2e, 'other.t@kmutnb.ac.th');
      const inputStudent = await signInStudent(
        e2e,
        's6601012345678@email.kmutnb.ac.th',
      );
      // When each calls it
      // Then the Teacher gets the same 404 as for a missing Classroom
      await expectErrorCode(
        inputOutsider.post(`/api/classrooms/${inputId}/close`),
        404,
        'CLASSROOM_NOT_FOUND',
      );
      await expectErrorCode(
        inputOutsider.post(`/api/classrooms/${inputId}/reopen`),
        404,
        'CLASSROOM_NOT_FOUND',
      );
      // And the Student is refused by Role
      await expectErrorCode(
        inputStudent.post(`/api/classrooms/${inputId}/close`),
        403,
        'FORBIDDEN',
      );
      await expectErrorCode(
        inputStudent.post(`/api/classrooms/${inputId}/reopen`),
        403,
        'FORBIDDEN',
      );
      // And nothing changed
      const { body: actualClassroom } = (await inputOwner
        .get(`/api/classrooms/${inputId}`)
        .expect(200)) as { body: unknown };
      expect(actualClassroom).toMatchObject({ closedAt: null });
    });
  });

  describe('DELETE /classrooms/:id', () => {
    it('the Classroom owner deletes it, and it is 404 for every ClassroomTeacher', async () => {
      // Given a Classroom with a second ClassroomTeacher
      const inputOwner = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputOwner);
      const inputColleague = await signInClassroomTeacher(
        e2e,
        'other.t@kmutnb.ac.th',
        inputId,
      );
      // When the owner deletes it
      await inputOwner.delete(`/api/classrooms/${inputId}`).expect(204);
      // Then it is gone for both
      for (const inputTeacher of [inputOwner, inputColleague]) {
        await expectErrorCode(
          inputTeacher.get(`/api/classrooms/${inputId}`),
          404,
          'CLASSROOM_NOT_FOUND',
        );
      }
      // And deleting it again is the same 404
      await expectErrorCode(
        inputOwner.delete(`/api/classrooms/${inputId}`),
        404,
        'CLASSROOM_NOT_FOUND',
      );
    });

    it('a ClassroomTeacher who is not the owner gets 403 FORBIDDEN, yet may edit, close and reopen', async () => {
      // Given a Classroom with a second ClassroomTeacher
      const inputOwner = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputOwner);
      const inputColleague = await signInClassroomTeacher(
        e2e,
        'other.t@kmutnb.ac.th',
        inputId,
      );
      // When the second ClassroomTeacher deletes it
      // Then it is refused
      await expectErrorCode(
        inputColleague.delete(`/api/classrooms/${inputId}`),
        403,
        'FORBIDDEN',
      );
      // And every other action works for them
      await inputColleague
        .patch(`/api/classrooms/${inputId}`)
        .send({ name: 'Renamed' })
        .expect(200);
      await inputColleague.post(`/api/classrooms/${inputId}/close`).expect(200);
      await inputColleague
        .post(`/api/classrooms/${inputId}/reopen`)
        .expect(200);
      // And the Classroom is still there
      await inputOwner.get(`/api/classrooms/${inputId}`).expect(200);
    });

    it('of several owner deletes at once, one succeeds and the rest get 404', async () => {
      // Given a Classroom
      const inputOwner = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputOwner);
      // When the owner sends six deletes at the same moment
      const actualResponses = await Promise.all(
        Array.from({ length: 6 }, () =>
          inputOwner.delete(`/api/classrooms/${inputId}`),
        ),
      );
      // Then only one deletes it and none is told they are not the owner
      const actualStatuses = actualResponses.map(({ status }) => status);
      expect(actualStatuses.sort()).toEqual([204, 404, 404, 404, 404, 404]);
    });

    it('the owner deletes a closed Classroom', async () => {
      // Given a closed Classroom
      const inputOwner = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputOwner);
      await inputOwner.post(`/api/classrooms/${inputId}/close`).expect(200);
      // When the owner deletes it
      // Then it is allowed
      await inputOwner.delete(`/api/classrooms/${inputId}`).expect(204);
    });

    it('erases its Problems and every Submission, a removed Student’s too, and nothing of another Classroom', async () => {
      // Given two Classrooms, each with a Student's judged Submission to its own Problem
      const { teacher, classroomId, sections, student, studentId } =
        await setUpClassroom(e2e);
      const inputOtherId = await createClassroom(teacher);
      const inputOtherSection = await createSection(teacher, inputOtherId);
      await student
        .post('/api/classrooms/join')
        .send({ joinCode: inputOtherSection.joinCode })
        .expect(201);
      const inputProblemIds: number[] = [];
      const inputSubmissionIds: number[] = [];
      for (const [inputId, inputSection] of [
        [classroomId, sections[0]],
        [inputOtherId, inputOtherSection],
      ] as const) {
        const { id: problemId } = await createProblem(e2e, inputId, 'A + B');
        await assignProblem(e2e, inputId, inputSection, problemId);
        inputProblemIds.push(problemId);
        const inputSubmissionId = await createSubmission(
          e2e,
          studentId,
          problemId,
          {
            createdAt: new Date('2026-10-20T16:00:00.000Z'),
            verdicts: ['ACCEPTED', 'WRONG_ANSWER'],
          },
        );
        inputSubmissionIds.push(inputSubmissionId);
      }
      const [, inputOtherProblemId] = inputProblemIds;
      const [inputErasedId, inputKeptId] = inputSubmissionIds;
      const expectedSubmission = await getSubmission(student, inputKeptId);
      // And the Student was removed from the first one
      await teacher
        .post(`/api/classrooms/${classroomId}/students/remove`)
        .send({ userIds: [studentId] })
        .expect(200);
      // When the owner deletes the first one
      await teacher.delete(`/api/classrooms/${classroomId}`).expect(204);
      // Then its Submission is gone, and only the other Classroom's rows are left
      await expectErrorCode(
        student.get(`/api/submissions/${inputErasedId}`),
        404,
        'SUBMISSION_NOT_FOUND',
      );
      const { Problem, Submission, Result } = e2e.app.get(PrismaService);
      const actualProblems = await Problem.select('id').all();
      expect(actualProblems).toEqual([{ id: inputOtherProblemId }]);
      const actualSubmissions = await Submission.select('id').all();
      expect(actualSubmissions).toEqual([{ id: inputKeptId }]);
      const actualResults = await Result.select('submissionId').all();
      expect(actualResults).toEqual([
        { submissionId: inputKeptId },
        { submissionId: inputKeptId },
      ]);
      // And the Student sees their Submission there as before
      expect(await getSubmission(student, inputKeptId)).toEqual(
        expectedSubmission,
      );
    });

    it('erases a Submission that was being saved when the delete arrived', async () => {
      // Given a Classroom with a Problem
      const { teacher, classroomId, studentId } = await setUpClassroom(e2e);
      const { id: problemId } = await createProblem(e2e, classroomId, 'A + B');
      const inputDigest = await storeText(e2e, 'int main() {}\n');
      // When the owner deletes it while a Submission to it is not committed yet
      const { inputDelete } = await db.transaction(async (tx) => {
        await tx.orm.public.Submission.create({
          userId: studentId,
          problemId,
          sourceDigest: inputDigest,
        });
        // `.then` sends the request now; without it supertest waits for the `await`.
        const inputDelete = teacher
          .delete(`/api/classrooms/${classroomId}`)
          .then((response) => response);
        await new Promise((resolve) => setTimeout(resolve, LOCK_WAIT_MS));
        // In an object, because the transaction would wait for a bare promise.
        return { inputDelete };
      });
      const actualResponse = await inputDelete;
      // Then the delete waited for it and erased it too
      expect(actualResponse.status).toBe(204);
      expect(await e2e.app.get(PrismaService).Submission.all()).toEqual([]);
    });

    it('waits for a request that is moving its Students instead of deadlocking with it', async () => {
      // Given two Students, the first stored after the second because they were moved
      const { teacher, classroomId, sections, student, studentId } =
        await setUpClassroom(e2e, MINIMAL_CLASSROOM, 2);
      const inputClassmate = await signInStudent(
        e2e,
        's6601012345679@email.kmutnb.ac.th',
      );
      await inputClassmate
        .post('/api/classrooms/join')
        .send({ joinCode: sections[0].joinCode })
        .expect(201);
      await teacher
        .post(`/api/classrooms/${classroomId}/students/move`)
        .send({ userIds: [studentId], sectionNumber: 2 })
        .expect(200);
      const inputUserIds = [studentId, await getUserId(inputClassmate)];
      // When the owner deletes the Classroom while a request locks the Students one after the other
      const { inputDelete } = await db.transaction(async (tx) => {
        let inputDelete: Promise<Response> | undefined;
        for (const inputUserId of inputUserIds) {
          await tx.orm.public.Enrollment.where({
            classroomId,
            userId: inputUserId,
          })
            .select('id')
            .forNoKeyUpdate()
            .first();
          // `.then` sends the request now; without it supertest waits for the `await`.
          inputDelete ??= teacher
            .delete(`/api/classrooms/${classroomId}`)
            .then((response) => response);
          await new Promise((resolve) => setTimeout(resolve, LOCK_WAIT_MS));
        }
        // In an object, because the transaction would wait for a bare promise.
        return { inputDelete };
      });
      const actualResponse = await inputDelete;
      // Then both succeed, and neither Student has the Classroom any more
      expect(actualResponse?.status).toBe(204);
      for (const inputDevice of [student, inputClassmate]) {
        await expectErrorCode(
          inputDevice.get(`/api/classrooms/${classroomId}`),
          404,
          'CLASSROOM_NOT_FOUND',
        );
      }
    });

    it('deleting: an outsider Teacher gets 404, a Student 403, and nothing changes', async () => {
      // Given a Classroom, a Teacher who is not its ClassroomTeacher and a Student
      const inputOwner = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputOwner);
      const inputOutsider = await signInTeacher(e2e, 'other.t@kmutnb.ac.th');
      const inputStudent = await signInStudent(
        e2e,
        's6601012345678@email.kmutnb.ac.th',
      );
      // When each calls it
      // Then the Teacher gets the same 404 as for a missing Classroom
      await expectErrorCode(
        inputOutsider.delete(`/api/classrooms/${inputId}`),
        404,
        'CLASSROOM_NOT_FOUND',
      );
      // And the Student is refused by Role
      await expectErrorCode(
        inputStudent.delete(`/api/classrooms/${inputId}`),
        403,
        'FORBIDDEN',
      );
      // And nothing changed
      const { body: actualClassroom } = (await inputOwner
        .get(`/api/classrooms/${inputId}`)
        .expect(200)) as { body: unknown };
      expect(actualClassroom).toMatchObject({ id: inputId });
    });
  });

  describe('GET /classrooms/:id/teacher-candidates', () => {
    /** Emails found by the owner's search, in the order returned. */
    async function searchEmails(
      inputOwner: TestAgent,
      classroomId: number,
      inputQuery: object,
    ): Promise<string[]> {
      const { body } = (await inputOwner
        .get(`/api/classrooms/${classroomId}/teacher-candidates`)
        .query(inputQuery)
        .expect(200)) as { body: { items: { email: string }[] } };
      return body.items.map(({ email }) => email);
    }

    it('shows id, Display name, email and avatar of matching Teachers with the page', async () => {
      // Given an owner and another Teacher
      const inputOwner = await signInTeacher(e2e, TEACHER_EMAIL, 'Somsak T.');
      const inputId = await createClassroom(inputOwner);
      const inputCandidate = await signInTeacher(
        e2e,
        'wanida.p@kmutnb.ac.th',
        'Wanida P.',
      );
      const inputCandidateId = await getUserId(inputCandidate);
      // When the owner searches part of the Display name in another case
      const { body: actualBody } = (await inputOwner
        .get(`/api/classrooms/${inputId}/teacher-candidates`)
        .query({ searchInput: 'NIDA' })
        .expect(200)) as { body: unknown };
      // Then the page holds exactly those fields, with the default page size
      expect(actualBody).toEqual({
        items: [
          {
            id: inputCandidateId,
            name: 'Wanida P.',
            email: 'wanida.p@kmutnb.ac.th',
            avatarUrl: 'https://example.com/avatar.png',
          },
        ],
        page: 1,
        pageSize: 20,
        total: 1,
      });
    });

    it('matches part of the email, and leaves out Students and current ClassroomTeachers', async () => {
      // Given a Classroom with a second ClassroomTeacher, an outside Teacher and a Student, all with matching emails
      const inputOwner = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputOwner);
      await signInClassroomTeacher(e2e, 'match.in@kmutnb.ac.th', inputId);
      await signInTeacher(e2e, 'match.out@kmutnb.ac.th');
      await signInStudent(e2e, 'match.student@kmutnb.ac.th');
      // When the owner searches part of those emails in another case
      // Then only the outside Teacher is found
      expect(
        await searchEmails(inputOwner, inputId, { searchInput: 'MATCH.' }),
      ).toEqual(['match.out@kmutnb.ac.th']);
    });

    it.each(['%', '_', '\\'])(
      'takes %s literally, not as a wildcard',
      async (inputCharacter) => {
        // Given one Teacher whose Display name has the character and one without
        const inputOwner = await signInTeacher(e2e, TEACHER_EMAIL);
        const inputId = await createClassroom(inputOwner);
        await signInTeacher(e2e, 'with.t@kmutnb.ac.th', `A${inputCharacter}B`);
        await signInTeacher(e2e, 'without.t@kmutnb.ac.th', 'AxB');
        // When the owner searches for it
        // Then only the first is found
        expect(
          await searchEmails(inputOwner, inputId, {
            searchInput: `a${inputCharacter}b`,
          }),
        ).toEqual(['with.t@kmutnb.ac.th']);
      },
    );

    it('returns one page in Display name order, with the total of every match', async () => {
      // Given three candidates created out of Display name order
      const inputOwner = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputOwner);
      await signInTeacher(e2e, 'charlie.t@kmutnb.ac.th', 'Match C');
      await signInTeacher(e2e, 'alpha.t@kmutnb.ac.th', 'Match A');
      await signInTeacher(e2e, 'bravo.t@kmutnb.ac.th', 'Match B');
      // When the owner asks for the second page of two
      const { body: actualBody } = (await inputOwner
        .get(`/api/classrooms/${inputId}/teacher-candidates`)
        .query({ searchInput: 'match', page: 2, pageSize: 2 })
        .expect(200)) as { body: unknown };
      // Then it holds the last one
      expect(actualBody).toMatchObject({
        items: [{ name: 'Match C' }],
        page: 2,
        pageSize: 2,
        total: 3,
      });
    });

    it.each([
      ['page 0', { searchInput: 'a', page: 0 }],
      ['page abc', { searchInput: 'a', page: 'abc' }],
      ['a page too large', { searchInput: 'a', page: 2_147_483_648 }],
      ['pageSize 0', { searchInput: 'a', pageSize: 0 }],
      ['pageSize 101', { searchInput: 'a', pageSize: 101 }],
      ['no searchInput', {}],
      ['an unknown parameter', { searchInput: 'a', sort: 'name' }],
    ])('refuses %s', async (_label, inputQuery) => {
      // Given a Classroom
      const inputOwner = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputOwner);
      // When the owner searches with it
      // Then it is refused
      await inputOwner
        .get(`/api/classrooms/${inputId}/teacher-candidates`)
        .query(inputQuery)
        .expect(400);
    });
  });

  describe('POST /classrooms/:id/teachers', () => {
    it('the owner adds a Teacher, who can then open the Classroom', async () => {
      // Given a Classroom and a Teacher outside it
      const inputOwner = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputOwner);
      const inputTeacher = await signInTeacher(e2e, 'other.t@kmutnb.ac.th');
      const inputTeacherId = await getUserId(inputTeacher);
      // When the owner adds them
      const actualResponse = await inputOwner
        .post(`/api/classrooms/${inputId}/teachers`)
        .send({ userId: inputTeacherId })
        .expect(200);
      // Then the answer has no body and they can open the Classroom
      expect(actualResponse.text).toBe('');
      await inputTeacher.get(`/api/classrooms/${inputId}`).expect(200);
    });

    it('refuses a Student and a User that does not exist with NOT_A_TEACHER', async () => {
      // Given a Classroom and a Student
      const inputOwner = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputOwner);
      const inputStudent = await signInStudent(
        e2e,
        's6601012345678@email.kmutnb.ac.th',
      );
      // When the owner adds the Student, or an id no User has
      // Then both are refused
      for (const inputUserId of [await getUserId(inputStudent), 999]) {
        await expectErrorCode(
          inputOwner
            .post(`/api/classrooms/${inputId}/teachers`)
            .send({ userId: inputUserId }),
          422,
          'NOT_A_TEACHER',
        );
      }
    });

    it('of several adds of one Teacher at once, one succeeds and the rest get ALREADY_CLASSROOM_TEACHER', async () => {
      // Given a Classroom and a Teacher outside it
      const inputOwner = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputOwner);
      const inputTeacher = await signInTeacher(e2e, 'other.t@kmutnb.ac.th');
      const inputUserId = await getUserId(inputTeacher);
      // When the owner adds them four times at the same moment
      const actualResponses = await Promise.all(
        Array.from({ length: 4 }, () =>
          inputOwner
            .post(`/api/classrooms/${inputId}/teachers`)
            .send({ userId: inputUserId }),
        ),
      );
      // Then only one adds them
      const actualStatuses = actualResponses.map(({ status }) => status);
      expect(actualStatuses.sort()).toEqual([200, 409, 409, 409]);
      // And adding them once more is refused too
      await expectErrorCode(
        inputOwner
          .post(`/api/classrooms/${inputId}/teachers`)
          .send({ userId: inputUserId }),
        409,
        'ALREADY_CLASSROOM_TEACHER',
      );
    });

    it('refuses adding the owner with ALREADY_CLASSROOM_TEACHER', async () => {
      // Given a Classroom
      const inputOwner = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputOwner);
      const inputOwnerId = await getUserId(inputOwner);
      // When the owner adds themselves
      // Then it is refused
      await expectErrorCode(
        inputOwner
          .post(`/api/classrooms/${inputId}/teachers`)
          .send({ userId: inputOwnerId }),
        409,
        'ALREADY_CLASSROOM_TEACHER',
      );
    });
  });

  describe('DELETE /classrooms/:id/teachers/:userId', () => {
    it('the owner removes a ClassroomTeacher, who then gets 404', async () => {
      // Given a Classroom with a second ClassroomTeacher
      const inputOwner = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputOwner);
      const inputColleague = await signInClassroomTeacher(
        e2e,
        'other.t@kmutnb.ac.th',
        inputId,
      );
      const inputUserId = await getUserId(inputColleague);
      // When the owner removes them
      const actualResponse = await inputOwner
        .delete(`/api/classrooms/${inputId}/teachers/${inputUserId}`)
        .expect(204);
      // Then the Classroom looks like it does not exist to them, and the owner keeps it
      expect(actualResponse.text).toBe('');
      await expectErrorCode(
        inputColleague.get(`/api/classrooms/${inputId}`),
        404,
        'CLASSROOM_NOT_FOUND',
      );
      await inputOwner.get(`/api/classrooms/${inputId}`).expect(200);
      // And removing them again is refused
      await expectErrorCode(
        inputOwner.delete(`/api/classrooms/${inputId}/teachers/${inputUserId}`),
        422,
        'NOT_A_CLASSROOM_TEACHER',
      );
    });

    it('a ClassroomTeacher who is not the owner leaves', async () => {
      // Given a Classroom with a second ClassroomTeacher
      const inputOwner = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputOwner);
      const inputColleague = await signInClassroomTeacher(
        e2e,
        'other.t@kmutnb.ac.th',
        inputId,
      );
      const inputColleagueId = await getUserId(inputColleague);
      // When they remove themselves
      await inputColleague
        .delete(`/api/classrooms/${inputId}/teachers/${inputColleagueId}`)
        .expect(204);
      // Then they no longer see the Classroom
      await expectErrorCode(
        inputColleague.get(`/api/classrooms/${inputId}`),
        404,
        'CLASSROOM_NOT_FOUND',
      );
    });

    it('a ClassroomTeacher who is not the owner cannot remove a third one', async () => {
      // Given a Classroom with three ClassroomTeachers
      const inputOwner = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputOwner);
      const inputColleague = await signInClassroomTeacher(
        e2e,
        'second.t@kmutnb.ac.th',
        inputId,
      );
      const inputThird = await signInClassroomTeacher(
        e2e,
        'third.t@kmutnb.ac.th',
        inputId,
      );
      const inputThirdId = await getUserId(inputThird);
      // When the second removes the third
      // Then it is refused and the third still sees the Classroom
      await expectErrorCode(
        inputColleague.delete(
          `/api/classrooms/${inputId}/teachers/${inputThirdId}`,
        ),
        403,
        'FORBIDDEN',
      );
      await inputThird.get(`/api/classrooms/${inputId}`).expect(200);
    });

    it('nobody removes the owner, the owner included', async () => {
      // Given a Classroom with a second ClassroomTeacher
      const inputOwner = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputOwner);
      const inputColleague = await signInClassroomTeacher(
        e2e,
        'other.t@kmutnb.ac.th',
        inputId,
      );
      const inputOwnerId = await getUserId(inputOwner);
      // When the owner leaves, or the other removes the owner
      // Then both are refused and the owner still sees the Classroom
      for (const inputTeacher of [inputOwner, inputColleague]) {
        await expectErrorCode(
          inputTeacher.delete(
            `/api/classrooms/${inputId}/teachers/${inputOwnerId}`,
          ),
          409,
          'OWNER_CANNOT_BE_REMOVED',
        );
      }
      await inputOwner.get(`/api/classrooms/${inputId}`).expect(200);
    });
  });

  describe('POST /classrooms/:id/owner', () => {
    it('hands ownership over; the previous owner stays a ClassroomTeacher and can leave', async () => {
      // Given a Classroom with a second ClassroomTeacher
      const inputOwner = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputOwner);
      const inputColleague = await signInClassroomTeacher(
        e2e,
        'other.t@kmutnb.ac.th',
        inputId,
      );
      const inputOwnerId = await getUserId(inputOwner);
      const inputColleagueId = await getUserId(inputColleague);
      // When the owner hands ownership to them
      const actualResponse = await inputOwner
        .post(`/api/classrooms/${inputId}/owner`)
        .send({ userId: inputColleagueId })
        .expect(200);
      // Then the previous owner still opens it and sees the new owner
      expect(actualResponse.text).toBe('');
      const { body: actualClassroom } = (await inputOwner
        .get(`/api/classrooms/${inputId}`)
        .expect(200)) as { body: unknown };
      expect(actualClassroom).toMatchObject({ ownerId: inputColleagueId });
      // And the owner's powers moved
      await expectErrorCode(
        inputOwner
          .post(`/api/classrooms/${inputId}/owner`)
          .send({ userId: inputOwnerId }),
        403,
        'FORBIDDEN',
      );
      await inputColleague
        .get(`/api/classrooms/${inputId}/teacher-candidates`)
        .query({ searchInput: '' })
        .expect(200);
      // And the previous owner can leave
      await inputOwner
        .delete(`/api/classrooms/${inputId}/teachers/${inputOwnerId}`)
        .expect(204);
      await expectErrorCode(
        inputOwner.get(`/api/classrooms/${inputId}`),
        404,
        'CLASSROOM_NOT_FOUND',
      );
    });

    it('keeps the recorded creator', async () => {
      // Given a Classroom with a second ClassroomTeacher
      const inputOwner = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputOwner);
      const inputColleague = await signInClassroomTeacher(
        e2e,
        'other.t@kmutnb.ac.th',
        inputId,
      );
      const inputColleagueId = await getUserId(inputColleague);
      const expectedCreatorId = await getUserId(inputOwner);
      // When the owner hands ownership to them
      await inputOwner
        .post(`/api/classrooms/${inputId}/owner`)
        .send({ userId: inputColleagueId })
        .expect(200);
      // Then the creator is still the first owner (no response shows it, so it is read through Prisma)
      const actualClassroom = await e2e.app
        .get(PrismaService)
        .Classroom.where({ id: inputId })
        .select('createdById')
        .first();
      expect(actualClassroom).toEqual({ createdById: expectedCreatorId });
    });

    it('refuses a Teacher who is not a ClassroomTeacher, and the owner stays', async () => {
      // Given a Classroom and a Teacher outside it
      const inputOwner = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputOwner);
      const inputOutsider = await signInTeacher(e2e, 'other.t@kmutnb.ac.th');
      const inputOutsiderId = await getUserId(inputOutsider);
      const expectedOwnerId = await getUserId(inputOwner);
      // When the owner hands ownership to them
      // Then it is refused
      await expectErrorCode(
        inputOwner
          .post(`/api/classrooms/${inputId}/owner`)
          .send({ userId: inputOutsiderId }),
        422,
        'NOT_A_CLASSROOM_TEACHER',
      );
      const { body: actualClassroom } = (await inputOwner
        .get(`/api/classrooms/${inputId}`)
        .expect(200)) as { body: unknown };
      expect(actualClassroom).toMatchObject({ ownerId: expectedOwnerId });
    });

    it('handing over to a ClassroomTeacher who is leaving never leaves an outsider as the owner', async () => {
      // Given a Classroom
      const inputOwner = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputColleague = await signInTeacher(e2e, 'other.t@kmutnb.ac.th');
      const inputColleagueId = await getUserId(inputColleague);
      for (let i = 0; i < 10; i++) {
        const inputId = await createClassroom(inputOwner);
        await inputOwner
          .post(`/api/classrooms/${inputId}/teachers`)
          .send({ userId: inputColleagueId })
          .expect(200);
        // When the hand-over and the leave are sent at the same moment
        const [actualHandOver, actualLeave] = await Promise.all([
          inputOwner
            .post(`/api/classrooms/${inputId}/owner`)
            .send({ userId: inputColleagueId }),
          inputColleague.delete(
            `/api/classrooms/${inputId}/teachers/${inputColleagueId}`,
          ),
        ]);
        // Then exactly one of them goes through
        expect([
          [200, 409],
          [422, 204],
        ]).toContainEqual([actualHandOver.status, actualLeave.status]);
      }
    });
  });

  describe('managing ClassroomTeachers: access', () => {
    const actions: [
      string,
      (device: TestAgent, classroomId: number, userId: number) => Test,
    ][] = [
      [
        'searching',
        (device, classroomId) =>
          device
            .get(`/api/classrooms/${classroomId}/teacher-candidates`)
            .query({ searchInput: '' }),
      ],
      [
        'adding',
        (device, classroomId, userId) =>
          device
            .post(`/api/classrooms/${classroomId}/teachers`)
            .send({ userId }),
      ],
      [
        'removing',
        (device, classroomId, userId) =>
          device.delete(`/api/classrooms/${classroomId}/teachers/${userId}`),
      ],
      [
        'handing over',
        (device, classroomId, userId) =>
          device.post(`/api/classrooms/${classroomId}/owner`).send({ userId }),
      ],
    ];

    it.each(actions)(
      '%s: another ClassroomTeacher gets 403, an outsider Teacher 404, a Student 403',
      async (_label, sendRequest) => {
        // Given a Classroom with two more ClassroomTeachers, an outsider Teacher and a Student
        const inputOwner = await signInTeacher(e2e, TEACHER_EMAIL);
        const inputId = await createClassroom(inputOwner);
        const inputColleague = await signInClassroomTeacher(
          e2e,
          'second.t@kmutnb.ac.th',
          inputId,
        );
        const inputThird = await signInClassroomTeacher(
          e2e,
          'third.t@kmutnb.ac.th',
          inputId,
        );
        const inputUserId = await getUserId(inputThird);
        const inputOutsider = await signInTeacher(e2e, 'other.t@kmutnb.ac.th');
        const inputStudent = await signInStudent(
          e2e,
          's6601012345678@email.kmutnb.ac.th',
        );
        // When each calls it
        // Then only membership decides between 403 and 404, and the Role comes first
        await expectErrorCode(
          sendRequest(inputColleague, inputId, inputUserId),
          403,
          'FORBIDDEN',
        );
        await expectErrorCode(
          sendRequest(inputOutsider, inputId, inputUserId),
          404,
          'CLASSROOM_NOT_FOUND',
        );
        await expectErrorCode(
          sendRequest(inputOwner, 999, inputUserId),
          404,
          'CLASSROOM_NOT_FOUND',
        );
        await expectErrorCode(
          sendRequest(inputStudent, inputId, inputUserId),
          403,
          'FORBIDDEN',
        );
      },
    );
  });

  it.each([
    ['a Classroom id above int4', '2147483648', 400],
    ['a Classroom id of 0', '0', 400],
    ['a Classroom id that is not a number', '1abc', 400],
    ['the largest int4 Classroom id', '2147483647', 404],
  ])('opening %s answers as expected', async (_label, inputId, expected) => {
    // Given a Teacher
    const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
    // When they open a Classroom by that id
    // Then an id no row can have is refused, and a possible one is only not found
    await inputTeacher.get(`/api/classrooms/${inputId}`).expect(expected);
  });

  it('refuses removing a userId above int4', async () => {
    // Given a Classroom
    const inputOwner = await signInTeacher(e2e, TEACHER_EMAIL);
    const inputId = await createClassroom(inputOwner);
    // When the owner removes an id no row can have
    // Then it is refused
    await inputOwner
      .delete(`/api/classrooms/${inputId}/teachers/2147483648`)
      .expect(400);
  });

  it.each(['teachers', 'owner'])(
    'POST /classrooms/:id/%s refuses a body without a valid userId',
    async (inputPath) => {
      // Given a Classroom
      const inputOwner = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputOwner);
      // When the owner sends a missing, malformed or out-of-range id
      // Then each is refused
      for (const inputBody of [
        {},
        { userId: null },
        { userId: '1' },
        { userId: 0 },
        { userId: 2_147_483_648 },
      ]) {
        await inputOwner
          .post(`/api/classrooms/${inputId}/${inputPath}`)
          .send(inputBody)
          .expect(400);
      }
    },
  );

  it.each([
    [
      'edit',
      (device: TestAgent, id: number): Test =>
        device.patch(`/api/classrooms/${id}`).send({ name: 'Renamed' }),
    ],
    [
      'close',
      (device: TestAgent, id: number): Test =>
        device.post(`/api/classrooms/${id}/close`),
    ],
    [
      'reopen',
      (device: TestAgent, id: number): Test =>
        device.post(`/api/classrooms/${id}/reopen`),
    ],
  ])('%s answers 200 with no body', async (_label, sendRequest) => {
    // Given a Classroom
    const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
    const inputId = await createClassroom(inputTeacher);
    // When its ClassroomTeacher calls it
    const actualResponse = await sendRequest(inputTeacher, inputId).expect(200);
    // Then the answer has no body
    expect(actualResponse.text).toBe('');
  });

  describe('access', () => {
    it('a Student creating a Classroom gets 403 FORBIDDEN, not Nest’s default body', async () => {
      // Given a Student
      const inputStudent = await signInStudent(
        e2e,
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
      const inputOwner = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputOwner);
      const inputOutsider = await signInTeacher(e2e, 'other.t@kmutnb.ac.th');
      const inputStudent = await signInStudent(
        e2e,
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
      await signInWithGoogle(
        e2e,
        inputDevice,
        's6601012345678@email.kmutnb.ac.th',
      );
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
      const inputCookieId = await e2e.app.get(SessionsService).createSession({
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
          .set('Cookie', `ngg.sid=${inputCookieId}`),
        401,
        'NOT_SIGNED_IN',
      );
    });
  });
});
