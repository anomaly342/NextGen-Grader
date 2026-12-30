import request, { type Test } from 'supertest';
import type TestAgent from 'supertest/lib/agent';
import type { ClassroomStudentsPageDto } from '@/classrooms/enrollments/dto';
import type { SectionDto } from '@/classrooms/sections/dto';
import { createClassroom } from './support/create-classroom.util';
import { createSection } from './support/create-section.util';
import { createE2eApp } from './support/e2e-app.util';
import { MINIMAL_CLASSROOM } from './support/e2e-data.constants';
import { expectErrorCode } from './support/expect-error-code.util';
import { getUserId } from './support/get-user-id.util';
import type { E2eApp } from './support/interfaces';
import { signInClassroomTeacher } from './support/sign-in-classroom-teacher.util';
import { signInStudent } from './support/sign-in-student.util';
import { signInTeacher } from './support/sign-in-teacher.util';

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

  /** A signed-in Student device with that Display name, already in the Section. */
  const joinAs = async (
    inputName: string,
    inputSection: Pick<SectionDto, 'joinCode'>,
  ): Promise<TestAgent> => {
    const inputStudent = await signInStudent(
      e2e,
      `student.${inputName}@email.kmutnb.ac.th`.toLowerCase(),
      inputName,
    );
    await join(inputStudent, inputSection).expect(201);
    return inputStudent;
  };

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
      [
        'with spaces inside it',
        (code) => `${code.slice(0, 3)} ${code.slice(3)}`,
      ],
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
      for (const inputJoinCode of [inputOld.joinCode, 'OOOOO', '']) {
        await expectErrorCode(
          join(inputStudent, { joinCode: inputJoinCode }),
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

    it('refuses a Join code with an extra character with JOIN_CODE_INVALID', async () => {
      // Given a Section
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher);
      const { joinCode } = await createSection(inputTeacher, inputId);
      const inputStudent = await signInStudent(e2e, STUDENT_EMAIL);
      // When a Student enters its Join code with one more character
      // Then no Section has it: the code is not cut to five characters
      await expectErrorCode(
        join(inputStudent, { joinCode: `${joinCode}A` }),
        404,
        'JOIN_CODE_INVALID',
      );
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
      const inputId = await createClassroom(inputTeacher);
      const inputSection = await createSection(inputTeacher, inputId);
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
      const inputOtherId = await createClassroom(inputTeacher);
      const inputElsewhere = await createSection(inputTeacher, inputOtherId);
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
    it('shows the Classroom and the Section number, and nothing else', async () => {
      // Given a Student enrolled in Section 2 of a Classroom with a description
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher, {
        ...MINIMAL_CLASSROOM,
        description: 'Intro to C++',
      });
      await createSection(inputTeacher, inputId);
      const inputSection = await createSection(inputTeacher, inputId);
      const inputStudent = await signInStudent(e2e, STUDENT_EMAIL);
      await join(inputStudent, inputSection).expect(201);
      // When they open the Classroom
      const actualResponse = await inputStudent
        .get(`/api/classrooms/${inputId}`)
        .expect(200);
      // Then it has no Join code, grading setting, owner or teachers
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
      const inputElsewhere = await createSection(inputTeacher, inputOtherId);
      const inputStudent = await signInStudent(e2e, STUDENT_EMAIL);
      await join(inputStudent, inputElsewhere).expect(201);
      // When they open the other one
      // Then it is hidden
      await expectErrorCode(
        inputStudent.get(`/api/classrooms/${inputId}`),
        404,
        'CLASSROOM_NOT_FOUND',
      );
    });
  });

  describe('GET /classrooms/:id/teachers as an enrolled Student', () => {
    it('lists the ClassroomTeachers and their Section teachers by Display name and avatar only', async () => {
      // Given a Classroom with two ClassroomTeachers, each listed on one Section
      const inputOwner = await signInTeacher(e2e, TEACHER_EMAIL, 'Somsak T.');
      const inputId = await createClassroom(inputOwner);
      await createSection(inputOwner, inputId);
      const inputSection = await createSection(inputOwner, inputId);
      const inputColleague = await signInClassroomTeacher(
        e2e,
        COLLEAGUE_EMAIL,
        inputId,
        'Wanida P.',
      );
      for (const [inputNumber, inputTeacher] of [
        [1, inputOwner],
        [2, inputColleague],
      ] as const) {
        const inputTeacherId = await getUserId(inputTeacher);
        await inputOwner
          .post(`/api/classrooms/${inputId}/sections/${inputNumber}/teachers`)
          .send({ userId: inputTeacherId })
          .expect(200);
      }
      // And a Student enrolled in Section 2
      const inputStudent = await signInStudent(e2e, STUDENT_EMAIL);
      await join(inputStudent, inputSection).expect(201);
      // When they list the teachers
      const actualResponse = await inputStudent
        .get(`/api/classrooms/${inputId}/teachers`)
        .expect(200);
      // Then both lists are in the order the teachers joined, with no email, User id or owner
      const expectedOwner = {
        name: 'Somsak T.',
        avatarUrl: 'https://example.com/avatar.png',
      };
      const expectedColleague = { ...expectedOwner, name: 'Wanida P.' };
      expect(actualResponse.body).toEqual({
        classroomTeachers: [expectedOwner, expectedColleague],
        sectionTeachers: [expectedColleague],
      });
    });

    it('an Enrollment in another Classroom gives CLASSROOM_NOT_FOUND for this one', async () => {
      // Given a Student enrolled in one of two Classrooms
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher);
      const inputOtherId = await createClassroom(inputTeacher);
      const inputElsewhere = await createSection(inputTeacher, inputOtherId);
      const inputStudent = await signInStudent(e2e, STUDENT_EMAIL);
      await join(inputStudent, inputElsewhere).expect(201);
      // When they list the teachers of the other one
      // Then it is hidden
      await expectErrorCode(
        inputStudent.get(`/api/classrooms/${inputId}/teachers`),
        404,
        'CLASSROOM_NOT_FOUND',
      );
    });
  });

  describe('GET /classrooms/:id/my-section', () => {
    it('gives an enrolled Student their own Section number, and nothing else', async () => {
      // Given a Student enrolled in Section 2 of a Classroom with two Sections
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher);
      await createSection(inputTeacher, inputId);
      const inputSection = await createSection(inputTeacher, inputId);
      const inputStudent = await signInStudent(e2e, STUDENT_EMAIL);
      await join(inputStudent, inputSection).expect(201);
      // When they ask for their Section
      const actualResponse = await inputStudent
        .get(`/api/classrooms/${inputId}/my-section`)
        .expect(200);
      // Then they get its number only
      expect(actualResponse.body).toEqual({ sectionNumber: 2 });
    });

    it('an Enrollment in another Classroom gives CLASSROOM_NOT_FOUND for this one', async () => {
      // Given a Student enrolled in one of two Classrooms
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher);
      const inputOtherId = await createClassroom(inputTeacher);
      const inputElsewhere = await createSection(inputTeacher, inputOtherId);
      const inputStudent = await signInStudent(e2e, STUDENT_EMAIL);
      await join(inputStudent, inputElsewhere).expect(201);
      // When they ask for their Section in the other one
      // Then it is hidden
      await expectErrorCode(
        inputStudent.get(`/api/classrooms/${inputId}/my-section`),
        404,
        'CLASSROOM_NOT_FOUND',
      );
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
    ['listing the Sections', (device, path) => device.get(`${path}/sections`)],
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
    ['listing every Student', (device, path) => device.get(`${path}/students`)],
    [
      'moving Students',
      (device, path) =>
        device
          .post(`${path}/students/move`)
          .send({ userIds: [1], sectionNumber: 1 }),
    ],
    [
      'removing Students',
      (device, path) =>
        device.post(`${path}/students/remove`).send({ userIds: [1] }),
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
    'deleting an %s Classroom with Students removes it for them, and its Join codes stop working',
    async (inputState) => {
      // Given a Classroom with two Sections, and a Student in one of them
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher);
      const inputSections = [
        await createSection(inputTeacher, inputId),
        await createSection(inputTeacher, inputId),
      ];
      const inputStudent = await signInStudent(e2e, STUDENT_EMAIL);
      await join(inputStudent, inputSections[0]).expect(201);
      if (inputState === 'closed') {
        await inputTeacher.post(`/api/classrooms/${inputId}/close`).expect(200);
      }
      // When the owner deletes it
      await inputTeacher.delete(`/api/classrooms/${inputId}`).expect(204);
      // Then neither of them finds it any more
      for (const inputDevice of [inputTeacher, inputStudent]) {
        const actualResponse = await inputDevice
          .get('/api/classrooms')
          .expect(200);
        expect(actualResponse.body).toMatchObject({ items: [], total: 0 });
      }
      // And no Section can be joined
      for (const inputSection of inputSections) {
        await expectErrorCode(
          join(inputStudent, inputSection),
          404,
          'JOIN_CODE_INVALID',
        );
      }
    },
  );

  it('when a join meets the deletion of its Section, exactly one of them succeeds', async () => {
    const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
    const inputStudent = await signInStudent(e2e, STUDENT_EMAIL);
    for (let round = 0; round < 10; round++) {
      // Given a Classroom with an empty Section
      const inputId = await createClassroom(inputTeacher);
      const inputSection = await createSection(inputTeacher, inputId);
      // When a Student joins at the same moment as it is deleted
      const [actualJoin, actualDelete] = await Promise.all([
        join(inputStudent, inputSection),
        inputTeacher.delete(`/api/classrooms/${inputId}/sections/1`),
      ]);
      // Then either the join or the deletion is refused, never with a 500
      if (actualJoin.status === 201) {
        expect(actualDelete.status).toBe(409);
        expect(actualDelete.body).toMatchObject({ code: 'SECTION_NOT_EMPTY' });
      } else {
        expect(actualDelete.status).toBe(204);
        expect(actualJoin.status).toBe(404);
        expect(actualJoin.body).toMatchObject({ code: 'JOIN_CODE_INVALID' });
      }
    }
  });

  it('when joins meet the deletion of their Classroom, it is always deleted and no join gets a 500', async () => {
    const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
    const inputStudents = [
      await signInStudent(e2e, STUDENT_EMAIL),
      await signInStudent(e2e, CLASSMATE_EMAIL),
    ];
    for (let round = 0; round < 10; round++) {
      // Given a Classroom with an empty Section
      const inputId = await createClassroom(inputTeacher);
      const inputSection = await createSection(inputTeacher, inputId);
      // When two Students join at the same moment as it is deleted
      const [actualDelete, ...actualJoins] = await Promise.all([
        inputTeacher.delete(`/api/classrooms/${inputId}`),
        ...inputStudents.map((inputStudent) =>
          join(inputStudent, inputSection),
        ),
      ]);
      // Then it is deleted, whether a join came before or after
      expect(actualDelete.status).toBe(204);
      for (const actualJoin of actualJoins) {
        if (actualJoin.status !== 201) {
          expect(actualJoin.status).toBe(404);
          expect(actualJoin.body).toMatchObject({ code: 'JOIN_CODE_INVALID' });
        }
      }
    }
    // And no Student is left in any of them
    for (const inputStudent of inputStudents) {
      const actualResponse = await inputStudent
        .get('/api/classrooms')
        .expect(200);
      expect(actualResponse.body).toMatchObject({ items: [], total: 0 });
    }
  });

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
      const inputStudent = await signInStudent(e2e, inputEmail);
      await join(inputStudent, inputSection).expect(201);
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

  describe('GET /classrooms/:id/students', () => {
    /** The Display names one page of the list holds, in the order returned, and its `total`. */
    async function listStudentNames(
      inputDevice: TestAgent,
      classroomId: number,
      inputQuery: object,
    ): Promise<{ names: string[]; total: number }> {
      const { body } = (await inputDevice
        .get(`/api/classrooms/${classroomId}/students`)
        .query(inputQuery)
        .expect(200)) as { body: ClassroomStudentsPageDto };
      return { names: body.items.map(({ name }) => name), total: body.total };
    }

    it('lists every Student by Section number, then Display name, one page at a time', async () => {
      // Given two Sections whose Students joined out of order, and a Student of another Classroom
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher);
      const inputFirst = await createSection(inputTeacher, inputId);
      const inputSecond = await createSection(inputTeacher, inputId);
      const inputOtherId = await createClassroom(inputTeacher);
      const inputElsewhere = await createSection(inputTeacher, inputOtherId);
      const expectedUserIds: Record<string, number> = {};
      for (const [inputName, inputSection] of [
        ['Anan', inputSecond],
        ['Chai', inputFirst],
        ['Boon', inputFirst],
        ['Dao', inputElsewhere],
      ] as const) {
        const inputStudent = await joinAs(inputName, inputSection);
        expectedUserIds[inputName] = await getUserId(inputStudent);
      }
      // When a ClassroomTeacher lists them
      const actualResponse = await inputTeacher
        .get(`/api/classrooms/${inputId}/students`)
        .expect(200);
      // Then the page holds exactly those fields, with the default page size
      const expectedAvatarUrl = 'https://example.com/avatar.png';
      expect(actualResponse.body).toEqual({
        items: [
          {
            userId: expectedUserIds.Boon,
            name: 'Boon',
            email: 'student.boon@email.kmutnb.ac.th',
            avatarUrl: expectedAvatarUrl,
            sectionNumber: 1,
          },
          {
            userId: expectedUserIds.Chai,
            name: 'Chai',
            email: 'student.chai@email.kmutnb.ac.th',
            avatarUrl: expectedAvatarUrl,
            sectionNumber: 1,
          },
          {
            userId: expectedUserIds.Anan,
            name: 'Anan',
            email: 'student.anan@email.kmutnb.ac.th',
            avatarUrl: expectedAvatarUrl,
            sectionNumber: 2,
          },
        ],
        page: 1,
        pageSize: 20,
        total: 3,
      });
      // And the second page of two holds the last one
      const actualPage = await inputTeacher
        .get(`/api/classrooms/${inputId}/students`)
        .query({ page: 2, pageSize: 2 })
        .expect(200);
      expect(actualPage.body).toMatchObject({
        items: [{ name: 'Anan' }],
        page: 2,
        pageSize: 2,
        total: 3,
      });
    });

    it('searchInput finds part of an email or Display name, in any case, and empty finds everyone', async () => {
      // Given two Students whose emails hold their student IDs, not their Display names
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher);
      const inputSection = await createSection(inputTeacher, inputId);
      const inputAnan = await signInStudent(e2e, STUDENT_EMAIL, 'Anan S.');
      await join(inputAnan, inputSection).expect(201);
      const inputBoon = await signInStudent(e2e, CLASSMATE_EMAIL, 'Boon T.');
      await join(inputBoon, inputSection).expect(201);
      // When a ClassroomTeacher searches
      // Then only the matching Students are listed and counted
      for (const [inputSearch, expectedNames] of [
        ['NAN s', ['Anan S.']],
        ['6601012345679', ['Boon T.']],
        ['S6601012345678@EMAIL', ['Anan S.']],
        ['nobody', []],
        ['', ['Anan S.', 'Boon T.']],
      ] as const) {
        expect(
          await listStudentNames(inputTeacher, inputId, {
            searchInput: inputSearch,
          }),
        ).toEqual({ names: expectedNames, total: expectedNames.length });
      }
    });

    it.each(['%', '_', '\\'])(
      'searchInput takes %s literally, not as a wildcard',
      async (inputCharacter) => {
        // Given one Student whose Display name has the character and one without
        const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
        const inputId = await createClassroom(inputTeacher);
        const inputSection = await createSection(inputTeacher, inputId);
        const inputWith = await signInStudent(
          e2e,
          STUDENT_EMAIL,
          `A${inputCharacter}B`,
        );
        await join(inputWith, inputSection).expect(201);
        const inputWithout = await signInStudent(e2e, CLASSMATE_EMAIL, 'AxB');
        await join(inputWithout, inputSection).expect(201);
        // When a ClassroomTeacher searches for it
        // Then only the first is found
        expect(
          await listStudentNames(inputTeacher, inputId, {
            searchInput: `a${inputCharacter}b`,
          }),
        ).toEqual({ names: [`A${inputCharacter}B`], total: 1 });
      },
    );

    it('sectionNumber lists only that Section, and a number the Classroom does not have gives an empty list', async () => {
      // Given two Sections with Students, and another Classroom that has a Section 3
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher);
      const inputFirst = await createSection(inputTeacher, inputId);
      const inputSecond = await createSection(inputTeacher, inputId);
      await joinAs('Anan', inputFirst);
      await joinAs('Chai', inputSecond);
      await joinAs('Boon', inputSecond);
      const inputOtherId = await createClassroom(inputTeacher);
      await createSection(inputTeacher, inputOtherId);
      await createSection(inputTeacher, inputOtherId);
      const inputOtherThird = await createSection(inputTeacher, inputOtherId);
      await joinAs('Dao', inputOtherThird);
      // When a ClassroomTeacher lists Section 2, then Section 3
      // Then Section 2 comes by Display name, and Section 3 is empty
      expect(
        await listStudentNames(inputTeacher, inputId, { sectionNumber: 2 }),
      ).toEqual({ names: ['Boon', 'Chai'], total: 2 });
      expect(
        await listStudentNames(inputTeacher, inputId, { sectionNumber: 3 }),
      ).toEqual({ names: [], total: 0 });
    });

    it('both filters combine, page by page in the usual order, in a closed Classroom', async () => {
      // Given a closed Classroom with three matching Students in two Sections, and one other in each
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher);
      const inputFirst = await createSection(inputTeacher, inputId);
      const inputSecond = await createSection(inputTeacher, inputId);
      await joinAs('MatchC', inputSecond);
      await joinAs('MatchA', inputSecond);
      await joinAs('MatchB', inputFirst);
      await joinAs('Anan', inputFirst);
      await joinAs('Boon', inputSecond);
      await inputTeacher.post(`/api/classrooms/${inputId}/close`).expect(200);
      // When a ClassroomTeacher searches the whole Classroom, its second page of two, and Section 2
      // Then each holds its matches in order, and `total` counts every match
      const inputSearch = { searchInput: 'match' };
      expect(
        await listStudentNames(inputTeacher, inputId, inputSearch),
      ).toEqual({
        names: ['MatchB', 'MatchA', 'MatchC'],
        total: 3,
      });
      expect(
        await listStudentNames(inputTeacher, inputId, {
          ...inputSearch,
          page: 2,
          pageSize: 2,
        }),
      ).toEqual({ names: ['MatchC'], total: 3 });
      expect(
        await listStudentNames(inputTeacher, inputId, {
          ...inputSearch,
          sectionNumber: 2,
        }),
      ).toEqual({ names: ['MatchA', 'MatchC'], total: 2 });
    });

    it.each([
      ['sectionNumber 0', { sectionNumber: 0 }],
      ['sectionNumber 1.5', { sectionNumber: 1.5 }],
      ['sectionNumber abc', { sectionNumber: 'abc' }],
      ['an empty sectionNumber', { sectionNumber: '' }],
      ['a sectionNumber too large', { sectionNumber: 2_147_483_648 }],
      ['searchInput given twice', { searchInput: ['a', 'b'] }],
    ])('refuses %s', async (_label, inputQuery) => {
      // Given a Classroom
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher);
      // When its ClassroomTeacher lists the Students with it
      // Then it is refused
      await inputTeacher
        .get(`/api/classrooms/${inputId}/students`)
        .query(inputQuery)
        .expect(400);
    });
  });

  describe('GET /classrooms/:id/sections/:sectionNumber/students', () => {
    it('refuses a Teacher with FORBIDDEN, the Classroom’s own included', async () => {
      // Given a Classroom with a Section, and a Teacher of another Classroom
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher);
      await createSection(inputTeacher, inputId);
      const inputOutsider = await signInTeacher(e2e, COLLEAGUE_EMAIL);
      // When each lists the Section's Students
      // Then both are refused by Role
      for (const inputDevice of [inputTeacher, inputOutsider]) {
        await expectErrorCode(
          inputDevice.get(`/api/classrooms/${inputId}/sections/1/students`),
          403,
          'FORBIDDEN',
        );
      }
    });

    it('shows a Student the Display name and avatar of their own Section, even in a closed Classroom, and refuses the others', async () => {
      // Given two Sections with Students, in a Classroom that was closed afterwards
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher);
      const inputFirst = await createSection(inputTeacher, inputId);
      const inputSecond = await createSection(inputTeacher, inputId);
      const inputStudent = await joinAs('Chai', inputFirst);
      await joinAs('Boon', inputFirst);
      await joinAs('Anan', inputSecond);
      await inputTeacher.post(`/api/classrooms/${inputId}/close`).expect(200);
      // When a Student of Section 1 lists it
      const inputPath = `/api/classrooms/${inputId}/sections`;
      const actualResponse = await inputStudent
        .get(`${inputPath}/1/students`)
        .expect(200);
      // Then they see exactly their classmates and themselves, without email or User id
      const expectedAvatarUrl = 'https://example.com/avatar.png';
      expect(actualResponse.body).toEqual({
        items: [
          { name: 'Boon', avatarUrl: expectedAvatarUrl },
          { name: 'Chai', avatarUrl: expectedAvatarUrl },
        ],
        page: 1,
        pageSize: 20,
        total: 2,
      });
      // And another Section is refused, and one that does not exist is not found
      await expectErrorCode(
        inputStudent.get(`${inputPath}/2/students`),
        403,
        'FORBIDDEN',
      );
      await expectErrorCode(
        inputStudent.get(`${inputPath}/3/students`),
        404,
        'SECTION_NOT_FOUND',
      );
      // And the second page of one holds the last one
      const actualPage = await inputStudent
        .get(`${inputPath}/1/students`)
        .query({ page: 2, pageSize: 1 })
        .expect(200);
      expect(actualPage.body).toEqual({
        items: [{ name: 'Chai', avatarUrl: expectedAvatarUrl }],
        page: 2,
        pageSize: 1,
        total: 2,
      });
    });
  });

  describe('POST /classrooms/:id/students/move', () => {
    it('moves several Students to another Section, even one closed to joining in a closed Classroom', async () => {
      // Given two Sections with Students, one of them in another Classroom too
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher);
      const inputFirst = await createSection(inputTeacher, inputId);
      const inputSecond = await createSection(inputTeacher, inputId);
      const inputOtherId = await createClassroom(inputTeacher);
      const inputElsewhere = await createSection(inputTeacher, inputOtherId);
      const inputChai = await joinAs('Chai', inputFirst);
      await join(inputChai, inputElsewhere).expect(201);
      const inputBoon = await joinAs('Boon', inputFirst);
      await joinAs('Anan', inputFirst);
      const inputDao = await joinAs('Dao', inputSecond);
      // And joining closed in Section 2, and the Classroom closed
      await inputTeacher
        .patch(`/api/classrooms/${inputId}/sections/2`)
        .send({ joiningOpen: false })
        .expect(200);
      await inputTeacher.post(`/api/classrooms/${inputId}/close`).expect(200);
      // When a ClassroomTeacher moves two of Section 1 and one already in Section 2 to Section 2
      const inputUserIds = [
        await getUserId(inputDao),
        await getUserId(inputChai),
        await getUserId(inputBoon),
      ];
      const actualResponse = await inputTeacher
        .post(`/api/classrooms/${inputId}/students/move`)
        .send({ userIds: inputUserIds, sectionNumber: 2 })
        .expect(200);
      // Then there is no body, and only those three are in Section 2
      expect(actualResponse.body).toEqual({});
      const actualStudents = await inputTeacher
        .get(`/api/classrooms/${inputId}/students`)
        .expect(200);
      expect(actualStudents.body).toMatchObject({
        items: [
          { name: 'Anan', sectionNumber: 1 },
          { name: 'Boon', sectionNumber: 2 },
          { name: 'Chai', sectionNumber: 2 },
          { name: 'Dao', sectionNumber: 2 },
        ],
      });
      // And a moved Student sees Section 2 and not Section 1 anymore
      const actualView = await inputChai
        .get(`/api/classrooms/${inputId}`)
        .expect(200);
      expect(actualView.body).toMatchObject({ sectionNumber: 2 });
      const actualClassmates = await inputChai
        .get(`/api/classrooms/${inputId}/sections/2/students`)
        .expect(200);
      expect(actualClassmates.body).toMatchObject({
        items: [{ name: 'Boon' }, { name: 'Chai' }, { name: 'Dao' }],
      });
      await expectErrorCode(
        inputChai.get(`/api/classrooms/${inputId}/sections/1/students`),
        403,
        'FORBIDDEN',
      );
      // And their place in the other Classroom is untouched
      const actualOther = await inputChai
        .get(`/api/classrooms/${inputOtherId}`)
        .expect(200);
      expect(actualOther.body).toMatchObject({ sectionNumber: 1 });
    });

    it('moves nobody when one of them has no Enrollment in the Classroom: STUDENT_NOT_FOUND', async () => {
      // Given a Student in Section 1 of two, and a Student of another Classroom only
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher);
      const inputFirst = await createSection(inputTeacher, inputId);
      await createSection(inputTeacher, inputId);
      const inputStudent = await joinAs('Chai', inputFirst);
      const inputStudentId = await getUserId(inputStudent);
      const inputOtherId = await createClassroom(inputTeacher);
      const inputElsewhere = await createSection(inputTeacher, inputOtherId);
      await createSection(inputTeacher, inputOtherId);
      const inputOutsider = await joinAs('Boon', inputElsewhere);
      // When a ClassroomTeacher moves the Student with that outsider, themselves or a User who does not exist
      // Then each is refused, whether the Section exists or not
      for (const inputUserId of [
        await getUserId(inputOutsider),
        await getUserId(inputTeacher),
        999_999,
      ]) {
        for (const inputNumber of [2, 3]) {
          await expectErrorCode(
            inputTeacher.post(`/api/classrooms/${inputId}/students/move`).send({
              userIds: [inputStudentId, inputUserId],
              sectionNumber: inputNumber,
            }),
            404,
            'STUDENT_NOT_FOUND',
          );
        }
      }
      // And neither Student moved
      for (const [inputDevice, inputClassroomId] of [
        [inputStudent, inputId],
        [inputOutsider, inputOtherId],
      ] as const) {
        const actualView = await inputDevice
          .get(`/api/classrooms/${inputClassroomId}`)
          .expect(200);
        expect(actualView.body).toMatchObject({ sectionNumber: 1 });
      }
    });

    it('refuses a number no Section of the Classroom has with 422, and one that is not a number with 400', async () => {
      // Given a Student in the only Section, and another Classroom with a Section 2
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher);
      const inputSection = await createSection(inputTeacher, inputId);
      const inputStudent = await joinAs('Chai', inputSection);
      const inputOtherId = await createClassroom(inputTeacher);
      await createSection(inputTeacher, inputOtherId);
      await createSection(inputTeacher, inputOtherId);
      const inputUserIds = [await getUserId(inputStudent)];
      const move = (inputNumber: unknown): Test =>
        inputTeacher
          .post(`/api/classrooms/${inputId}/students/move`)
          .send({ userIds: inputUserIds, sectionNumber: inputNumber });
      // When a ClassroomTeacher moves them to Section 2
      // Then it is refused
      await expectErrorCode(move(2), 422, 'SECTION_NOT_FOUND');
      // And so is a value no Section can have as its number
      for (const inputNumber of ['1', 0, 1.5, null, undefined, 2_147_483_648]) {
        await move(inputNumber).expect(400);
      }
      // And the Student did not move
      const actualView = await inputStudent
        .get(`/api/classrooms/${inputId}`)
        .expect(200);
      expect(actualView.body).toMatchObject({ sectionNumber: 1 });
    });

    it('when a move meets the removal of its Section, exactly one of them succeeds', async () => {
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputStudent = await signInStudent(e2e, STUDENT_EMAIL);
      const inputUserIds = [await getUserId(inputStudent)];
      for (let round = 0; round < 10; round++) {
        // Given a Student in Section 1, and an empty Section 2
        const inputId = await createClassroom(inputTeacher);
        const inputFirst = await createSection(inputTeacher, inputId);
        await createSection(inputTeacher, inputId);
        await join(inputStudent, inputFirst).expect(201);
        // When they are moved to Section 2 at the same moment as it is removed
        const [actualMove, actualRemoval] = await Promise.all([
          inputTeacher
            .post(`/api/classrooms/${inputId}/students/move`)
            .send({ userIds: inputUserIds, sectionNumber: 2 }),
          inputTeacher.delete(`/api/classrooms/${inputId}/sections/2`),
        ]);
        // Then either the move or the removal is refused, never with a 500
        if (actualMove.status === 200) {
          expect(actualRemoval.status).toBe(409);
          expect(actualRemoval.body).toMatchObject({
            code: 'SECTION_NOT_EMPTY',
          });
        } else {
          expect(actualRemoval.status).toBe(204);
          expect(actualMove.status).toBe(422);
          expect(actualMove.body).toMatchObject({ code: 'SECTION_NOT_FOUND' });
        }
        // And the Student is where the answer says
        const actualView = await inputStudent
          .get(`/api/classrooms/${inputId}`)
          .expect(200);
        expect(actualView.body).toMatchObject({
          sectionNumber: actualMove.status === 200 ? 2 : 1,
        });
      }
    });
  });

  describe('POST /classrooms/:id/students/remove', () => {
    it('removes several Students, who lose the Classroom and can join again', async () => {
      // Given three Students in two Sections, one of them in another Classroom too
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher);
      const inputFirst = await createSection(inputTeacher, inputId);
      const inputSecond = await createSection(inputTeacher, inputId);
      const inputOtherId = await createClassroom(inputTeacher);
      const inputElsewhere = await createSection(inputTeacher, inputOtherId);
      const inputChai = await joinAs('Chai', inputFirst);
      await join(inputChai, inputElsewhere).expect(201);
      const inputDao = await joinAs('Dao', inputSecond);
      const inputClassmate = await joinAs('Boon', inputFirst);
      // When a ClassroomTeacher removes one of each Section
      const inputUserIds = [
        await getUserId(inputDao),
        await getUserId(inputChai),
      ];
      const actualResponse = await inputTeacher
        .post(`/api/classrooms/${inputId}/students/remove`)
        .send({ userIds: inputUserIds })
        .expect(200);
      // Then there is no body, and the Classroom is hidden from both
      expect(actualResponse.text).toBe('');
      for (const [inputDevice, inputNumber] of [
        [inputChai, 1],
        [inputDao, 2],
      ] as const) {
        for (const inputPath of ['', `/sections/${inputNumber}/students`]) {
          await expectErrorCode(
            inputDevice.get(`/api/classrooms/${inputId}${inputPath}`),
            404,
            'CLASSROOM_NOT_FOUND',
          );
        }
      }
      // And the classmate and the other Classroom are untouched
      await inputClassmate.get(`/api/classrooms/${inputId}`).expect(200);
      await inputChai.get(`/api/classrooms/${inputOtherId}`).expect(200);
      // And they can join again
      for (const [inputDevice, inputSection] of [
        [inputChai, inputFirst],
        [inputDao, inputSecond],
      ] as const) {
        await join(inputDevice, inputSection).expect(201);
        await inputDevice.get(`/api/classrooms/${inputId}`).expect(200);
      }
    });

    it('removes nobody when one of them has no Enrollment in the Classroom: STUDENT_NOT_FOUND', async () => {
      // Given a Student of the Classroom, and a Student of another Classroom only
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher);
      const inputSection = await createSection(inputTeacher, inputId);
      const inputStudent = await joinAs('Chai', inputSection);
      const inputStudentId = await getUserId(inputStudent);
      const inputOtherId = await createClassroom(inputTeacher);
      const inputElsewhere = await createSection(inputTeacher, inputOtherId);
      const inputOutsider = await joinAs('Boon', inputElsewhere);
      // When a ClassroomTeacher removes that outsider, themselves or a User who does not exist, alone or with the Student
      // Then each is refused
      for (const inputUserId of [
        await getUserId(inputOutsider),
        await getUserId(inputTeacher),
        999_999,
      ]) {
        for (const inputUserIds of [
          [inputUserId],
          [inputStudentId, inputUserId],
        ]) {
          await expectErrorCode(
            inputTeacher
              .post(`/api/classrooms/${inputId}/students/remove`)
              .send({ userIds: inputUserIds }),
            404,
            'STUDENT_NOT_FOUND',
          );
        }
      }
      // And both Classrooms keep their Student
      await inputStudent.get(`/api/classrooms/${inputId}`).expect(200);
      await inputOutsider.get(`/api/classrooms/${inputOtherId}`).expect(200);
    });

    it('of two removals of the same Students at the same moment, one succeeds and the other gets STUDENT_NOT_FOUND', async () => {
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher);
      const inputSection = await createSection(inputTeacher, inputId);
      const inputChai = await signInStudent(e2e, STUDENT_EMAIL);
      const inputBoon = await signInStudent(e2e, CLASSMATE_EMAIL);
      const inputUserIds = [
        await getUserId(inputChai),
        await getUserId(inputBoon),
      ];
      for (let round = 0; round < 10; round++) {
        // Given two Students of the Classroom
        await join(inputChai, inputSection).expect(201);
        await join(inputBoon, inputSection).expect(201);
        // When both are removed twice at the same moment, listed in opposite orders
        const actualResponses = await Promise.all(
          [inputUserIds, inputUserIds.toReversed()].map((userIds) =>
            inputTeacher
              .post(`/api/classrooms/${inputId}/students/remove`)
              .send({ userIds }),
          ),
        );
        // Then only one removal finds them
        expect(actualResponses.map(({ status }) => status).sort()).toEqual([
          200, 404,
        ]);
        expect(
          actualResponses.find(({ status }) => status === 404)?.body,
        ).toMatchObject({ code: 'STUDENT_NOT_FOUND' });
      }
    });
  });

  describe.each<
    [string, (device: TestAgent, classroomId: number, userId: number) => Test]
  >([
    [
      'listing',
      (device, classroomId) =>
        device.get(`/api/classrooms/${classroomId}/students`),
    ],
    [
      'moving',
      (device, classroomId, userId) =>
        device
          .post(`/api/classrooms/${classroomId}/students/move`)
          .send({ userIds: [userId], sectionNumber: 1 }),
    ],
    [
      'removing',
      (device, classroomId, userId) =>
        device
          .post(`/api/classrooms/${classroomId}/students/remove`)
          .send({ userIds: [userId] }),
    ],
  ])('Students access: %s', (_label, send) => {
    it('a ClassroomTeacher who is not the owner may, while the Classroom is closed', async () => {
      // Given a closed Classroom with a Student and a second ClassroomTeacher
      const inputOwner = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputOwner);
      const inputSection = await createSection(inputOwner, inputId);
      const inputStudent = await joinAs('Chai', inputSection);
      const inputColleague = await signInClassroomTeacher(
        e2e,
        COLLEAGUE_EMAIL,
        inputId,
      );
      const inputStudentId = await getUserId(inputStudent);
      await inputOwner.post(`/api/classrooms/${inputId}/close`).expect(200);
      // When the second ClassroomTeacher calls it
      // Then it works
      await send(inputColleague, inputId, inputStudentId).expect(200);
    });

    it('an outsider Teacher and a missing Classroom get the same 404, and nothing changes', async () => {
      // Given a Classroom with a Student, and an outsider Teacher
      const inputOwner = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputOwner);
      const inputSection = await createSection(inputOwner, inputId);
      const inputStudent = await joinAs('Chai', inputSection);
      const inputUserId = await getUserId(inputStudent);
      const inputOutsider = await signInTeacher(e2e, COLLEAGUE_EMAIL);
      // When the outsider calls it, and the owner names a Classroom that does not exist
      // Then neither can tell whether it exists
      for (const [inputDevice, inputClassroomId] of [
        [inputOutsider, inputId],
        [inputOwner, 999],
      ] as const) {
        await expectErrorCode(
          send(inputDevice, inputClassroomId, inputUserId),
          404,
          'CLASSROOM_NOT_FOUND',
        );
      }
      // And the Student is still enrolled
      await inputStudent.get(`/api/classrooms/${inputId}`).expect(200);
    });
  });

  it.each([
    ['move', { sectionNumber: 2 }],
    ['remove', {}],
  ])(
    'POST /classrooms/:id/students/%s takes 1 to 500 different User ids and refuses anything else with 400',
    async (inputAction, inputOtherFields) => {
      // Given a Student in Section 1 of two
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher);
      const inputFirst = await createSection(inputTeacher, inputId);
      await createSection(inputTeacher, inputId);
      const inputStudent = await joinAs('Chai', inputFirst);
      const inputUserId = await getUserId(inputStudent);
      const send = (inputUserIds: unknown): Test =>
        inputTeacher
          .post(`/api/classrooms/${inputId}/students/${inputAction}`)
          .send({ userIds: inputUserIds, ...inputOtherFields });
      const inputTooManyIds = Array.from(
        { length: 501 },
        (_, i) => 100_000 + i,
      );
      // When a ClassroomTeacher sends another list
      // Then it is refused
      for (const inputUserIds of [
        [],
        [inputUserId, inputUserId],
        inputTooManyIds,
        inputUserId,
        undefined,
        null,
        [String(inputUserId)],
        [0],
        [1.5],
        [null],
        [2_147_483_648],
      ]) {
        await send(inputUserIds).expect(400);
      }
      // And 500 ids are not too many: these are only not enrolled
      await expectErrorCode(
        send(inputTooManyIds.slice(1)),
        404,
        'STUDENT_NOT_FOUND',
      );
      // And the Student is still in Section 1
      const actualView = await inputStudent
        .get(`/api/classrooms/${inputId}`)
        .expect(200);
      expect(actualView.body).toMatchObject({ sectionNumber: 1 });
    },
  );

  it('a Student with no Enrollment gets 404 for the Section list, whatever the number', async () => {
    // Given a Classroom with one Section, and a Student who has not joined it
    const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
    const inputId = await createClassroom(inputTeacher);
    await createSection(inputTeacher, inputId);
    const inputStudent = await signInStudent(e2e, STUDENT_EMAIL);
    // When they list a Section that exists and one that does not
    // Then they cannot tell them apart
    for (const inputNumber of [1, 2]) {
      await expectErrorCode(
        inputStudent.get(
          `/api/classrooms/${inputId}/sections/${inputNumber}/students`,
        ),
        404,
        'CLASSROOM_NOT_FOUND',
      );
    }
  });
});
