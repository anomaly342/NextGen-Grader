import request, { type Test } from 'supertest';
import type TestAgent from 'supertest/lib/agent';
import type { SectionDto } from '@/classrooms/sections/dto/section.dto';
import { PrismaService } from '@/prisma/prisma.service';
import { createClassroom } from './support/create-classroom.util';
import { createSection } from './support/create-section.util';
import { createE2eApp } from './support/e2e-app.util';
import { MINIMAL_CLASSROOM } from './support/e2e-data.constants';
import { expectErrorCode } from './support/expect-error-code.util';
import { getUserId } from './support/get-user-id.util';
import type { E2eApp } from './support/interfaces/e2e-app.interface';
import { signInClassroomTeacher } from './support/sign-in-classroom-teacher.util';
import { signInStudent } from './support/sign-in-student.util';
import { signInTeacher } from './support/sign-in-teacher.util';
import { signInWithGoogle } from './support/sign-in-with-google.util';

const TEACHER_EMAIL = 'somsak.t@kmutnb.ac.th';
const COLLEAGUE_EMAIL = 'second.t@kmutnb.ac.th';
const STUDENT_EMAIL = 's6601012345678@email.kmutnb.ac.th';
const CLASSMATE_EMAIL = 's6601012345679@email.kmutnb.ac.th';

describe('Enrollments (e2e)', () => {
  let e2e: E2eApp;

  /** A join with a Section's Join code, not sent until awaited. */
  const join = (
    inputDevice: TestAgent,
    { joinCode }: Pick<SectionDto, 'joinCode'>,
  ): Test => inputDevice.post('/api/classrooms/join').send({ joinCode });

  beforeAll(async () => {
    e2e = await createE2eApp();
  });

  beforeEach(async () => {
    await e2e.resetState();
  });

  afterAll(async () => {
    await e2e.close();
  });

  describe('POST /classrooms/join', () => {
    it.each<[string, (code: string) => string]>([
      ['as it is', (code) => code],
      ['in lower case', (code) => code.toLowerCase()],
      ['with spaces around it', (code) => ` \t${code}  `],
    ])(
      'a Student joins with the Join code %s and gets the Classroom id and Section number',
      async (_label, writeCode) => {
        // Given a Classroom with two Sections, after another Classroom
        const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
        await createClassroom(inputTeacher);
        const inputId = await createClassroom(inputTeacher);
        await createSection(inputTeacher, inputId);
        const { joinCode } = await createSection(inputTeacher, inputId);
        const inputStudent = await signInStudent(e2e, STUDENT_EMAIL);
        // When a Student enters Section 2's Join code
        const actualResponse = await inputStudent
          .post('/api/classrooms/join')
          .send({ joinCode: writeCode(joinCode) })
          .expect(201);
        // Then the answer says where they are now
        expect(actualResponse.body).toEqual({
          classroomId: inputId,
          sectionNumber: 2,
        });
      },
    );

    it('refuses a code no Section has with JOIN_CODE_INVALID, an old one included', async () => {
      // Given a Section whose Join code was regenerated
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher);
      const inputOld = await createSection(inputTeacher, inputId);
      const inputPath = `/api/classrooms/${inputId}/sections/1`;
      await inputTeacher.post(`${inputPath}/join-code`).expect(200);
      const inputStudent = await signInStudent(e2e, STUDENT_EMAIL);
      // When a Student enters the old code, one that is never generated, or nothing
      // Then no Section has it
      for (const joinCode of [inputOld.joinCode, 'OOOOO', '']) {
        await expectErrorCode(
          join(inputStudent, { joinCode }),
          404,
          'JOIN_CODE_INVALID',
        );
      }
      // And the new code works
      const { body: inputNew } = (await inputTeacher
        .get(inputPath)
        .expect(200)) as { body: SectionDto };
      await join(inputStudent, inputNew).expect(201);
    });

    it.each([{}, { joinCode: null }, { joinCode: 12345 }])(
      'refuses the body %j',
      async (inputBody) => {
        // Given a Student
        const inputStudent = await signInStudent(e2e, STUDENT_EMAIL);
        // When they join without a Join code in text
        // Then the body fails validation
        await inputStudent
          .post('/api/classrooms/join')
          .send(inputBody)
          .expect(400);
      },
    );

    it('refuses a Teacher with FORBIDDEN, and a caller who is not signed in', async () => {
      // Given a Section, its ClassroomTeacher and an outsider Teacher
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputSection = await createSection(
        inputTeacher,
        await createClassroom(inputTeacher),
      );
      const inputOutsider = await signInTeacher(e2e, COLLEAGUE_EMAIL);
      // When either enters its Join code
      // Then the Role is refused
      for (const inputDevice of [inputTeacher, inputOutsider]) {
        await expectErrorCode(
          join(inputDevice, inputSection),
          403,
          'FORBIDDEN',
        );
      }
      // And without a session it is NOT_SIGNED_IN
      await expectErrorCode(
        join(request.agent(e2e.webHost), inputSection),
        401,
        'NOT_SIGNED_IN',
      );
    });

    it('refuses with JOINING_CLOSED while joining is closed for that Section only', async () => {
      // Given two Sections, with joining closed for Section 1
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher);
      const inputSection = await createSection(inputTeacher, inputId);
      const inputOther = await createSection(inputTeacher, inputId);
      const inputPath = `/api/classrooms/${inputId}/sections/1`;
      await inputTeacher
        .patch(inputPath)
        .send({ joiningOpen: false })
        .expect(200);
      // When Students enter each Join code
      // Then only Section 1's is refused
      const inputStudent = await signInStudent(e2e, STUDENT_EMAIL);
      const inputClassmate = await signInStudent(e2e, CLASSMATE_EMAIL);
      await expectErrorCode(
        join(inputStudent, inputSection),
        409,
        'JOINING_CLOSED',
      );
      await join(inputClassmate, inputOther).expect(201);
      // And it works once joining is open again
      await inputTeacher
        .patch(inputPath)
        .send({ joiningOpen: true })
        .expect(200);
      await join(inputStudent, inputSection).expect(201);
    });

    it('refuses with CLASSROOM_CLOSED until the Classroom is reopened', async () => {
      // Given a closed Classroom with a Section open to joining
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher);
      const inputSection = await createSection(inputTeacher, inputId);
      await inputTeacher.post(`/api/classrooms/${inputId}/close`).expect(200);
      // When a Student enters its Join code
      // Then it is refused
      const inputStudent = await signInStudent(e2e, STUDENT_EMAIL);
      await expectErrorCode(
        join(inputStudent, inputSection),
        409,
        'CLASSROOM_CLOSED',
      );
      // And it works once the Classroom is reopened
      await inputTeacher.post(`/api/classrooms/${inputId}/reopen`).expect(200);
      await join(inputStudent, inputSection).expect(201);
    });

    it('refuses a second join in one Classroom with ALREADY_ENROLLED, and allows another Classroom', async () => {
      // Given a Student enrolled in Section 1, and a Section in another Classroom
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher);
      const inputSection = await createSection(inputTeacher, inputId);
      const inputSibling = await createSection(inputTeacher, inputId);
      const inputElsewhere = await createSection(
        inputTeacher,
        await createClassroom(inputTeacher),
      );
      const inputStudent = await signInStudent(e2e, STUDENT_EMAIL);
      await join(inputStudent, inputSection).expect(201);
      // When they enter that Join code again, or Section 2's
      // Then both are refused
      for (const inputAgain of [inputSection, inputSibling]) {
        await expectErrorCode(
          join(inputStudent, inputAgain),
          409,
          'ALREADY_ENROLLED',
        );
      }
      // And the other Classroom takes them
      await join(inputStudent, inputElsewhere).expect(201);
    });

    it('of two parallel joins with codes of two Sections, one succeeds and the other gets ALREADY_ENROLLED', async () => {
      // Given a Classroom with two Sections
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher);
      const inputSections = [
        await createSection(inputTeacher, inputId),
        await createSection(inputTeacher, inputId),
      ];
      const inputStudent = await signInStudent(e2e, STUDENT_EMAIL);
      // When one Student sends both codes at the same moment
      const actualResponses = await Promise.all(
        inputSections.map((inputSection) => join(inputStudent, inputSection)),
      );
      // Then exactly one is accepted
      expect(actualResponses.map(({ status }) => status).sort()).toEqual([
        201, 409,
      ]);
      expect(
        actualResponses.find(({ status }) => status === 409)?.body,
      ).toMatchObject({ code: 'ALREADY_ENROLLED' });
    });
  });

  describe('GET /classrooms/:id as an enrolled Student', () => {
    it('shows the Classroom, the Section number and both teacher lists, and nothing else', async () => {
      // Given a Classroom with two ClassroomTeachers, each listed on one Section
      const inputOwner = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputOwner, {
        ...MINIMAL_CLASSROOM,
        description: 'Intro to C++',
      });
      await createSection(inputOwner, inputId);
      const inputSection = await createSection(inputOwner, inputId);
      const inputColleague = await signInClassroomTeacher(
        e2e,
        COLLEAGUE_EMAIL,
        inputId,
      );
      for (const [inputNumber, inputTeacher] of [
        [1, inputOwner],
        [2, inputColleague],
      ] as const) {
        await inputOwner
          .post(`/api/classrooms/${inputId}/sections/${inputNumber}/teachers`)
          .send({ userId: await getUserId(inputTeacher) })
          .expect(200);
      }
      // And a Student enrolled in Section 2
      const inputStudent = await signInStudent(e2e, STUDENT_EMAIL);
      await join(inputStudent, inputSection).expect(201);
      // When they open the Classroom
      const actualResponse = await inputStudent
        .get(`/api/classrooms/${inputId}`)
        .expect(200);
      // Then it has no Join code, grading setting, owner or User id
      const expectedOwner = {
        name: 'Test User',
        email: TEACHER_EMAIL,
        avatarUrl: 'https://example.com/avatar.png',
      };
      const expectedColleague = { ...expectedOwner, email: COLLEAGUE_EMAIL };
      expect(actualResponse.body).toEqual({
        id: inputId,
        courseCode: '010123120',
        name: 'Programming Fundamentals',
        description: 'Intro to C++',
        academicYear: 2569,
        semester: 'FIRST',
        language: 'CPP17',
        closedAt: null,
        sectionNumber: 2,
        classroomTeachers: [expectedOwner, expectedColleague],
        sectionTeachers: [expectedColleague],
      });
    });

    it('still opens once the Classroom is closed, and shows that it is', async () => {
      // Given a Student enrolled in a Classroom that was closed afterwards
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher);
      const inputSection = await createSection(inputTeacher, inputId);
      const inputStudent = await signInStudent(e2e, STUDENT_EMAIL);
      await join(inputStudent, inputSection).expect(201);
      await inputTeacher.post(`/api/classrooms/${inputId}/close`).expect(200);
      // When they open it
      const actualResponse = await inputStudent
        .get(`/api/classrooms/${inputId}`)
        .expect(200);
      // Then it has the time it was closed
      expect(actualResponse.body).toMatchObject({
        closedAt: '2026-11-01T09:00:00.000Z',
      });
    });

    it('an Enrollment in another Classroom does not open this one', async () => {
      // Given a Student enrolled in one of two Classrooms
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher);
      const inputOtherId = await createClassroom(inputTeacher);
      const inputStudent = await signInStudent(e2e, STUDENT_EMAIL);
      await join(
        inputStudent,
        await createSection(inputTeacher, inputOtherId),
      ).expect(201);
      // When they open the other one
      // Then it is hidden
      await expectErrorCode(
        inputStudent.get(`/api/classrooms/${inputId}`),
        404,
        'CLASSROOM_NOT_FOUND',
      );
    });

    it('a Student who became a Teacher keeps the Student view until they are a ClassroomTeacher', async () => {
      // Given a Student enrolled in a Classroom who then became a Teacher
      const inputOwner = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputOwner);
      const inputSection = await createSection(inputOwner, inputId);
      const inputDevice = await signInStudent(e2e, STUDENT_EMAIL);
      await join(inputDevice, inputSection).expect(201);
      await e2e.app
        .get(PrismaService)
        .User.where({ email: STUDENT_EMAIL })
        .update({ role: 'TEACHER' });
      await signInWithGoogle(e2e, inputDevice, STUDENT_EMAIL);
      // When they open it
      const actualBefore = await inputDevice
        .get(`/api/classrooms/${inputId}`)
        .expect(200);
      // Then it is the Student view
      expect(actualBefore.body).toMatchObject({ sectionNumber: 1 });
      // And the ClassroomTeacher view once the owner adds them
      await inputOwner
        .post(`/api/classrooms/${inputId}/teachers`)
        .send({ userId: await getUserId(inputDevice) })
        .expect(200);
      const actualAfter = await inputDevice
        .get(`/api/classrooms/${inputId}`)
        .expect(200);
      expect(actualAfter.body).toMatchObject({ sections: [{ number: 1 }] });
    });
  });

  it.each<[string, (device: TestAgent, path: string) => Test]>([
    ['editing', (device, path) => device.patch(path).send({ name: 'Mine' })],
    ['closing', (device, path) => device.post(`${path}/close`)],
    ['reopening', (device, path) => device.post(`${path}/reopen`)],
    ['deleting', (device, path) => device.delete(path)],
    [
      'searching Teachers',
      (device, path) => device.get(`${path}/teacher-candidates?searchInput=`),
    ],
    [
      'adding a Teacher',
      (device, path) => device.post(`${path}/teachers`).send({ userId: 1 }),
    ],
    [
      'removing a Teacher',
      (device, path) => device.delete(`${path}/teachers/1`),
    ],
    [
      'handing over',
      (device, path) => device.post(`${path}/owner`).send({ userId: 1 }),
    ],
    ['creating a Section', (device, path) => device.post(`${path}/sections`)],
    ['opening a Section', (device, path) => device.get(`${path}/sections/1`)],
    [
      'closing joining',
      (device, path) =>
        device.patch(`${path}/sections/1`).send({ joiningOpen: false }),
    ],
    [
      'regenerating a Join code',
      (device, path) => device.post(`${path}/sections/1/join-code`),
    ],
    [
      'removing a Section',
      (device, path) => device.delete(`${path}/sections/1`),
    ],
    [
      'listing a Section teacher',
      (device, path) =>
        device.post(`${path}/sections/1/teachers`).send({ userId: 1 }),
    ],
    [
      'unlisting a Section teacher',
      (device, path) => device.delete(`${path}/sections/1/teachers/1`),
    ],
  ])(
    '%s: a Student of the Classroom gets 403 FORBIDDEN',
    async (_label, sendRequest) => {
      // Given a Student enrolled in a Classroom
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher);
      const inputSection = await createSection(inputTeacher, inputId);
      const inputStudent = await signInStudent(e2e, STUDENT_EMAIL);
      await join(inputStudent, inputSection).expect(201);
      // When they try it
      // Then they are refused by Role
      await expectErrorCode(
        sendRequest(inputStudent, `/api/classrooms/${inputId}`),
        403,
        'FORBIDDEN',
      );
    },
  );

  it('removing a Section with Students is refused with SECTION_NOT_EMPTY, an empty one is removed', async () => {
    // Given two Sections, with a Student in Section 1
    const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
    const inputId = await createClassroom(inputTeacher);
    const inputSection = await createSection(inputTeacher, inputId);
    await createSection(inputTeacher, inputId);
    const inputStudent = await signInStudent(e2e, STUDENT_EMAIL);
    await join(inputStudent, inputSection).expect(201);
    // When a ClassroomTeacher removes both
    // Then only the empty one goes
    await expectErrorCode(
      inputTeacher.delete(`/api/classrooms/${inputId}/sections/1`),
      409,
      'SECTION_NOT_EMPTY',
    );
    await inputTeacher
      .delete(`/api/classrooms/${inputId}/sections/2`)
      .expect(204);
    // And Section 1 still has its Student
    const actualResponse = await inputTeacher
      .get(`/api/classrooms/${inputId}/sections/1`)
      .expect(200);
    expect(actualResponse.body).toMatchObject({ studentCount: 1 });
  });

  it.each(['open', 'closed'])(
    'deleting an %s Classroom with Students is refused with CLASSROOM_NOT_EMPTY',
    async (inputState) => {
      // Given a Classroom with two Sections, and a Student in one of them
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher);
      const inputSection = await createSection(inputTeacher, inputId);
      await createSection(inputTeacher, inputId);
      const inputStudent = await signInStudent(e2e, STUDENT_EMAIL);
      await join(inputStudent, inputSection).expect(201);
      if (inputState === 'closed') {
        await inputTeacher.post(`/api/classrooms/${inputId}/close`).expect(200);
      }
      // When the owner deletes it
      await expectErrorCode(
        inputTeacher.delete(`/api/classrooms/${inputId}`),
        409,
        'CLASSROOM_NOT_EMPTY',
      );
      // Then it still has both Sections and the Student
      const actualClassroom = await inputTeacher
        .get(`/api/classrooms/${inputId}`)
        .expect(200);
      expect(actualClassroom.body).toMatchObject({
        sections: [{ number: 1 }, { number: 2 }],
      });
      const actualSection = await inputTeacher
        .get(`/api/classrooms/${inputId}/sections/1`)
        .expect(200);
      expect(actualSection.body).toMatchObject({ studentCount: 1 });
    },
  );

  it.each<[string, string, (classroomId: number) => string]>([
    [
      'Section',
      'SECTION_NOT_EMPTY',
      (id) => `/api/classrooms/${id}/sections/1`,
    ],
    ['Classroom', 'CLASSROOM_NOT_EMPTY', (id) => `/api/classrooms/${id}`],
  ])(
    'when a join meets the deletion of its %s, exactly one of them succeeds',
    async (_label, expectedCode, getPath) => {
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputStudent = await signInStudent(e2e, STUDENT_EMAIL);
      for (let round = 0; round < 10; round++) {
        // Given a Classroom with an empty Section
        const inputId = await createClassroom(inputTeacher);
        const inputSection = await createSection(inputTeacher, inputId);
        // When a Student joins at the same moment as it is deleted
        const [actualJoin, actualDelete] = await Promise.all([
          join(inputStudent, inputSection),
          inputTeacher.delete(getPath(inputId)),
        ]);
        // Then either the join or the deletion is refused, never with a 500
        if (actualJoin.status === 201) {
          expect(actualDelete.status).toBe(409);
          expect(actualDelete.body).toMatchObject({ code: expectedCode });
        } else {
          expect(actualDelete.status).toBe(204);
          expect(actualJoin.status).toBe(404);
          expect(actualJoin.body).toMatchObject({ code: 'JOIN_CODE_INVALID' });
        }
      }
    },
  );

  it('opening a Section shows how many Students are in it', async () => {
    // Given two Sections, with two Students in Section 1 and one in Section 2
    const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
    const inputId = await createClassroom(inputTeacher);
    const inputFirst = await createSection(inputTeacher, inputId);
    const inputSecond = await createSection(inputTeacher, inputId);
    for (const [inputEmail, inputSection] of [
      [STUDENT_EMAIL, inputFirst],
      [CLASSMATE_EMAIL, inputFirst],
      ['s6601012345680@email.kmutnb.ac.th', inputSecond],
    ] as const) {
      await join(await signInStudent(e2e, inputEmail), inputSection).expect(
        201,
      );
    }
    // When a ClassroomTeacher opens each
    // Then each counts its own Students
    for (const [inputNumber, expectedCount] of [
      [1, 2],
      [2, 1],
    ] as const) {
      const actualResponse = await inputTeacher
        .get(`/api/classrooms/${inputId}/sections/${inputNumber}`)
        .expect(200);
      expect(actualResponse.body).toMatchObject({
        studentCount: expectedCount,
      });
    }
  });
});
