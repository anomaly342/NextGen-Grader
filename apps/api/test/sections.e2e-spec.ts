import request, { type Test } from 'supertest';
import type TestAgent from 'supertest/lib/agent';
import type { SectionDto } from '@/classrooms/dto/section.dto';
import { SectionsService } from '@/classrooms/sections.service';
import { PrismaService } from '@/prisma/prisma.service';
import { createE2eApp } from './support/e2e-app.util';
import type { E2eApp } from './support/interfaces/e2e-app.interface';

const TEACHER_EMAIL = 'somsak.t@kmutnb.ac.th';
const OUTSIDER_EMAIL = 'other.t@kmutnb.ac.th';
const STUDENT_EMAIL = 's6601012345678@email.kmutnb.ac.th';
const PASSWORD = 'password123';

const CLASSROOM = {
  courseCode: '010123120',
  name: 'Programming Fundamentals',
  academicYear: 2569,
  semester: 'FIRST',
} as const;

/** Five characters without the look-alikes 0, O, 1, I and L. */
const JOIN_CODE_PATTERN = /^[A-HJKMNP-Z2-9]{5}$/;

describe('Sections (e2e)', () => {
  let e2e: E2eApp;

  /** Runs the whole Google flow on `inputDevice` as `email`. */
  async function signInWithGoogle(
    inputDevice: TestAgent,
    email: string,
  ): Promise<void> {
    const code = `code-for-${email}-${Math.random()}`;
    e2e.google.registerCode(code, { email });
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
  async function signInStudent(email: string): Promise<TestAgent> {
    const device = request.agent(e2e.webHost);
    await signInWithGoogle(device, email);
    await device
      .post('/api/auth/setup')
      .send({
        username: email.split('@')[0].replace(/\W/g, '_').slice(0, 20),
        password: PASSWORD,
      })
      .expect(200);
    return device;
  }

  /** A signed-in Teacher device: the Role is set through Prisma, then they sign in again. */
  async function signInTeacher(email: string): Promise<TestAgent> {
    const device = await signInStudent(email);
    await e2e.app
      .get(PrismaService)
      .User.where({ email })
      .update({ role: 'TEACHER' });
    await signInWithGoogle(device, email);
    return device;
  }

  /** Creates a Classroom as `inputDevice` and returns its id. */
  async function createClassroom(inputDevice: TestAgent): Promise<number> {
    const { body } = (await inputDevice
      .post('/api/classrooms')
      .send(CLASSROOM)
      .expect(201)) as { body: { id: number } };
    return body.id;
  }

  /** Creates a Section as `inputDevice` and returns it. */
  async function createSection(
    inputDevice: TestAgent,
    classroomId: number,
  ): Promise<SectionDto> {
    const { body } = (await inputDevice
      .post(`/api/classrooms/${classroomId}/sections`)
      .expect(201)) as { body: SectionDto };
    return body;
  }

  /** Every Section in the ClassroomTeacher view. */
  async function getSections(
    inputDevice: TestAgent,
    classroomId: number,
  ): Promise<readonly SectionDto[]> {
    const { body } = (await inputDevice
      .get(`/api/classrooms/${classroomId}`)
      .expect(200)) as { body: { sections: readonly SectionDto[] } };
    return body.sections;
  }

  /**
   * Makes `codes` the next Join codes generated, in that order; random ones
   * follow. Reaches into a private method: HTTP alone cannot force a collision.
   */
  function queueJoinCodes(...codes: readonly string[]): void {
    const service = e2e.app.get<unknown, { generateJoinCode(): string }>(
      SectionsService,
    );
    const mockGenerateJoinCode = jest.spyOn(service, 'generateJoinCode');
    for (const code of codes) mockGenerateJoinCode.mockReturnValueOnce(code);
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
    jest.restoreAllMocks(); // drops Join codes a test left queued
    await e2e.resetState();
  });

  afterAll(async () => {
    await e2e.close();
  });

  describe('POST /classrooms/:id/sections', () => {
    it('numbers Sections 1, 2, 3 and answers with each whole new Section', async () => {
      // Given a Classroom
      const inputTeacher = await signInTeacher(TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher);
      // When its ClassroomTeacher creates three Sections
      const actualSections = [
        await createSection(inputTeacher, inputId),
        await createSection(inputTeacher, inputId),
        await createSection(inputTeacher, inputId),
      ];
      // Then each has the next number, its own Join code, and nobody in it
      expect(actualSections).toEqual(
        [1, 2, 3].map((number) => ({
          number,
          joinCode: expect.stringMatching(JOIN_CODE_PATTERN) as unknown,
          joiningOpen: true,
          studentCount: 0,
          sectionTeachers: [],
        })),
      );
      expect(new Set(actualSections.map(({ joinCode }) => joinCode)).size).toBe(
        3,
      );
      // And the ClassroomTeacher view lists the same Sections
      expect(await getSections(inputTeacher, inputId)).toEqual(actualSections);
    });

    it('starts at 1 in every Classroom', async () => {
      // Given a Classroom with a Section
      const inputTeacher = await signInTeacher(TEACHER_EMAIL);
      await createSection(inputTeacher, await createClassroom(inputTeacher));
      // When a Section is created in another Classroom
      const actualSection = await createSection(
        inputTeacher,
        await createClassroom(inputTeacher),
      );
      // Then it is Section 1 there
      expect(actualSection.number).toBe(1);
    });

    it('parallel creates get different numbers', async () => {
      // Given a Classroom
      const inputTeacher = await signInTeacher(TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher);
      // When five Sections are created at the same moment
      const actualSections = await Promise.all(
        Array.from({ length: 5 }, () => createSection(inputTeacher, inputId)),
      );
      // Then they are Sections 1 to 5
      expect(actualSections.map(({ number }) => number).sort()).toEqual([
        1, 2, 3, 4, 5,
      ]);
    });

    it('retries when the Join code is already used, even in another Classroom', async () => {
      // Given a Section in one Classroom, and a generator about to repeat its code
      const inputTeacher = await signInTeacher(TEACHER_EMAIL);
      queueJoinCodes('AAAAA');
      await createSection(inputTeacher, await createClassroom(inputTeacher));
      queueJoinCodes('AAAAA', 'BBBBB');
      // When a Section is created in another Classroom
      const actualSection = await createSection(
        inputTeacher,
        await createClassroom(inputTeacher),
      );
      // Then it gets the fresh code
      expect(actualSection).toMatchObject({ number: 1, joinCode: 'BBBBB' });
    });

    it('gives up with a 500 when every code is already used', async () => {
      // Given a Section, and a generator that keeps repeating its code
      const inputTeacher = await signInTeacher(TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher);
      const { joinCode } = await createSection(inputTeacher, inputId);
      queueJoinCodes(...Array.from({ length: 100 }, () => joinCode));
      // When another Section is created
      // Then it fails and no Section was added
      await inputTeacher
        .post(`/api/classrooms/${inputId}/sections`)
        .expect(500);
      expect(await getSections(inputTeacher, inputId)).toHaveLength(1);
    });
  });

  describe('PATCH /classrooms/:id/sections/:sectionNumber', () => {
    it('closes and reopens joining for that Section only', async () => {
      // Given a Classroom with two Sections
      const inputTeacher = await signInTeacher(TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher);
      await createSection(inputTeacher, inputId);
      await createSection(inputTeacher, inputId);
      async function getJoiningOpen(): Promise<readonly boolean[]> {
        const sections = await getSections(inputTeacher, inputId);
        return sections.map(({ joiningOpen }) => joiningOpen);
      }
      // When joining is closed for Section 2
      const actualResponse = await inputTeacher
        .patch(`/api/classrooms/${inputId}/sections/2`)
        .send({ joiningOpen: false })
        .expect(200);
      // Then only that Section is closed, and the answer has no body
      expect(actualResponse.text).toBe('');
      expect(await getJoiningOpen()).toEqual([true, false]);
      // When it is reopened
      await inputTeacher
        .patch(`/api/classrooms/${inputId}/sections/2`)
        .send({ joiningOpen: true })
        .expect(200);
      // Then both are open
      expect(await getJoiningOpen()).toEqual([true, true]);
    });

    it.each([
      ['no body', undefined],
      ['no joiningOpen', {}],
      ['null', { joiningOpen: null }],
      ['a string', { joiningOpen: 'false' }],
      ['a Section number', { joiningOpen: true, number: 9 }],
    ])('refuses %s', async (_label, inputBody) => {
      // Given a Section
      const inputTeacher = await signInTeacher(TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher);
      await createSection(inputTeacher, inputId);
      // When it is edited with that body
      // Then it is refused
      await inputTeacher
        .patch(`/api/classrooms/${inputId}/sections/1`)
        .send(inputBody)
        .expect(400);
    });
  });

  describe('POST /classrooms/:id/sections/:sectionNumber/join-code', () => {
    it('gives the Section a new code and leaves the old one unused', async () => {
      // Given a Classroom with two Sections
      const inputTeacher = await signInTeacher(TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher);
      queueJoinCodes('AAAAA', 'BBBBB', 'CCCCC');
      await createSection(inputTeacher, inputId);
      await createSection(inputTeacher, inputId);
      // When Section 1's code is regenerated
      const actualResponse = await inputTeacher
        .post(`/api/classrooms/${inputId}/sections/1/join-code`)
        .expect(200);
      // Then only Section 1 has a new code, and the answer has no body
      expect(actualResponse.text).toBe('');
      expect(await getSections(inputTeacher, inputId)).toMatchObject([
        { number: 1, joinCode: 'CCCCC' },
        { number: 2, joinCode: 'BBBBB' },
      ]);
    });

    it.each([
      ['another Section’s', 'BBBBB'],
      ['the Section’s own', 'AAAAA'],
    ])(
      'retries when the generator returns %s code',
      async (_label, inputCode) => {
        // Given two Sections, and a generator about to repeat a code
        const inputTeacher = await signInTeacher(TEACHER_EMAIL);
        const inputId = await createClassroom(inputTeacher);
        queueJoinCodes('AAAAA', 'BBBBB', inputCode, 'CCCCC');
        await createSection(inputTeacher, inputId);
        await createSection(inputTeacher, inputId);
        // When Section 1's code is regenerated
        await inputTeacher
          .post(`/api/classrooms/${inputId}/sections/1/join-code`)
          .expect(200);
        // Then it gets the fresh code
        expect(await getSections(inputTeacher, inputId)).toMatchObject([
          { number: 1, joinCode: 'CCCCC' },
          { number: 2, joinCode: 'BBBBB' },
        ]);
      },
    );
  });

  describe('DELETE /classrooms/:id/sections/:sectionNumber', () => {
    it('removes an empty Section and leaves the other numbers unchanged', async () => {
      // Given a Classroom with three Sections
      const inputTeacher = await signInTeacher(TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher);
      const actualFirst = await createSection(inputTeacher, inputId);
      await createSection(inputTeacher, inputId);
      const actualThird = await createSection(inputTeacher, inputId);
      // When Section 2 is removed
      await inputTeacher
        .delete(`/api/classrooms/${inputId}/sections/2`)
        .expect(204);
      // Then Sections 1 and 3 stay, and the next one is 4
      expect(await getSections(inputTeacher, inputId)).toEqual([
        actualFirst,
        actualThird,
      ]);
      expect(await createSection(inputTeacher, inputId)).toMatchObject({
        number: 4,
      });
    });

    it('removing the highest Section frees its number for the next one', async () => {
      // Given a Classroom with two Sections
      const inputTeacher = await signInTeacher(TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher);
      await createSection(inputTeacher, inputId);
      await createSection(inputTeacher, inputId);
      // When Section 2 is removed and a new Section is created
      await inputTeacher
        .delete(`/api/classrooms/${inputId}/sections/2`)
        .expect(204);
      const actualSection = await createSection(inputTeacher, inputId);
      // Then it is one above the highest existing number
      expect(actualSection.number).toBe(2);
    });
  });

  it('deleting a Classroom frees its Sections’ Join codes', async () => {
    // Given a Classroom with a Section
    const inputTeacher = await signInTeacher(TEACHER_EMAIL);
    const inputId = await createClassroom(inputTeacher);
    queueJoinCodes('AAAAA');
    await createSection(inputTeacher, inputId);
    // When the owner deletes the Classroom
    await inputTeacher.delete(`/api/classrooms/${inputId}`).expect(204);
    // Then another Classroom's Section can get that code
    queueJoinCodes('AAAAA');
    expect(
      await createSection(inputTeacher, await createClassroom(inputTeacher)),
    ).toMatchObject({ joinCode: 'AAAAA' });
  });

  describe('every Section action', () => {
    const sectionActions: [
      string,
      number,
      (device: TestAgent, classroomId: number, sectionNumber: number) => Test,
    ][] = [
      [
        'editing',
        200,
        (device, classroomId, sectionNumber) =>
          device
            .patch(`/api/classrooms/${classroomId}/sections/${sectionNumber}`)
            .send({ joiningOpen: false }),
      ],
      [
        'regenerating',
        200,
        (device, classroomId, sectionNumber) =>
          device.post(
            `/api/classrooms/${classroomId}/sections/${sectionNumber}/join-code`,
          ),
      ],
      [
        'removing',
        204,
        (device, classroomId, sectionNumber) =>
          device.delete(
            `/api/classrooms/${classroomId}/sections/${sectionNumber}`,
          ),
      ],
    ];
    const actions: typeof sectionActions = [
      [
        'creating',
        201,
        (device, classroomId) =>
          device.post(`/api/classrooms/${classroomId}/sections`),
      ],
      ...sectionActions,
    ];

    it.each(sectionActions)(
      '%s: a number with no Section in this Classroom gets SECTION_NOT_FOUND',
      async (_label, _status, sendRequest) => {
        // Given a Classroom whose Section 1 was removed, and another that has Sections 1 and 2
        const inputTeacher = await signInTeacher(TEACHER_EMAIL);
        const inputId = await createClassroom(inputTeacher);
        await createSection(inputTeacher, inputId);
        await inputTeacher
          .delete(`/api/classrooms/${inputId}/sections/1`)
          .expect(204);
        const inputOtherId = await createClassroom(inputTeacher);
        await createSection(inputTeacher, inputOtherId);
        await createSection(inputTeacher, inputOtherId);
        // When it names the removed number and one that was never created
        // Then both are not found, and a number no row can have is refused
        await expectErrorCode(
          sendRequest(inputTeacher, inputId, 1),
          404,
          'SECTION_NOT_FOUND',
        );
        await expectErrorCode(
          sendRequest(inputTeacher, inputId, 2),
          404,
          'SECTION_NOT_FOUND',
        );
        await sendRequest(inputTeacher, inputId, 2_147_483_648).expect(400);
      },
    );

    it.each(actions)(
      '%s: a ClassroomTeacher who is not the owner may, while the Classroom is closed',
      async (_label, expectedStatus, sendRequest) => {
        // Given a closed Classroom with a Section and a second ClassroomTeacher
        const inputOwner = await signInTeacher(TEACHER_EMAIL);
        const inputId = await createClassroom(inputOwner);
        await createSection(inputOwner, inputId);
        const inputColleague = await signInTeacher(OUTSIDER_EMAIL);
        const { body: colleague } = (await inputColleague
          .get('/api/auth/me')
          .expect(200)) as { body: { id: number } };
        await inputOwner
          .post(`/api/classrooms/${inputId}/teachers`)
          .send({ userId: colleague.id })
          .expect(200);
        await inputOwner.post(`/api/classrooms/${inputId}/close`).expect(200);
        // When the second ClassroomTeacher calls it
        // Then it works
        await sendRequest(inputColleague, inputId, 1).expect(expectedStatus);
      },
    );

    it.each(actions)(
      '%s: an outsider Teacher gets 404, a Student 403, and nothing changes',
      async (_label, _status, sendRequest) => {
        // Given a Classroom with a Section, an outsider Teacher and a Student
        const inputOwner = await signInTeacher(TEACHER_EMAIL);
        const inputId = await createClassroom(inputOwner);
        const expectedSection = await createSection(inputOwner, inputId);
        const inputOutsider = await signInTeacher(OUTSIDER_EMAIL);
        const inputStudent = await signInStudent(STUDENT_EMAIL);
        // When each calls it, on a Section that exists and on one that does not
        // Then the outsider cannot tell them apart, nor from a missing Classroom
        for (const inputNumber of [1, 2]) {
          await expectErrorCode(
            sendRequest(inputOutsider, inputId, inputNumber),
            404,
            'CLASSROOM_NOT_FOUND',
          );
        }
        await expectErrorCode(
          sendRequest(inputOwner, 999, 1),
          404,
          'CLASSROOM_NOT_FOUND',
        );
        await expectErrorCode(
          sendRequest(inputStudent, inputId, 1),
          403,
          'FORBIDDEN',
        );
        // And the Section is as it was
        expect(await getSections(inputOwner, inputId)).toEqual([
          expectedSection,
        ]);
      },
    );
  });
});
