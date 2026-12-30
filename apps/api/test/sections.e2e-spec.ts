import { SchedulerRegistry } from '@nestjs/schedule';
import { Client as PostgresClient } from 'pg';
import type { Test } from 'supertest';
import type TestAgent from 'supertest/lib/agent';
import type { SectionDto, SectionSummaryDto } from '@/classrooms/sections/dto';
import { SectionsService } from '@/classrooms/sections/sections.service';
import { createClassroom } from './support/create-classroom.util';
import { createSection } from './support/create-section.util';
import { createE2eApp } from './support/e2e-app.util';
import { MINIMAL_CLASSROOM } from './support/e2e-data.constants';
import { expectErrorCode } from './support/expect-error-code.util';
import { getUserId } from './support/get-user-id.util';
import type { E2eApp } from './support/interfaces';
import { setUpClassroom } from './support/set-up-classroom.util';
import { signInClassroomTeacher } from './support/sign-in-classroom-teacher.util';
import { signInStudent } from './support/sign-in-student.util';
import { signInTeacher } from './support/sign-in-teacher.util';

const TEACHER_EMAIL = 'somsak.t@kmutnb.ac.th';
const OUTSIDER_EMAIL = 'other.t@kmutnb.ac.th';
const COLLEAGUE_EMAIL = 'second.t@kmutnb.ac.th';
const STUDENT_EMAIL = 's6601012345678@email.kmutnb.ac.th';

/** Five characters without the look-alikes 0, O, 1, I and L. */
const JOIN_CODE_PATTERN = /^[A-HJKMNP-Z2-9]{5}$/;

describe('Sections (e2e)', () => {
  let e2e: E2eApp;

  /** Every Section the ClassroomTeacher view lists. */
  async function listSectionSummaries(
    inputDevice: TestAgent,
    classroomId: number,
  ): Promise<readonly SectionSummaryDto[]> {
    const { body } = (await inputDevice
      .get(`/api/classrooms/${classroomId}`)
      .expect(200)) as { body: { sections: readonly SectionSummaryDto[] } };
    return body.sections;
  }

  /** Every Section the ClassroomTeacher view lists, each opened on its own route. */
  async function getSections(
    inputDevice: TestAgent,
    classroomId: number,
  ): Promise<readonly SectionDto[]> {
    const sections: SectionDto[] = [];
    for (const { number } of await listSectionSummaries(
      inputDevice,
      classroomId,
    )) {
      const { body } = (await inputDevice
        .get(`/api/classrooms/${classroomId}/sections/${number}`)
        .expect(200)) as { body: SectionDto };
      sections.push(body);
    }
    return sections;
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
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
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
          id: expect.any(Number) as unknown,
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
      // And opening each answers the same Section
      expect(await getSections(inputTeacher, inputId)).toEqual(actualSections);
    });

    it('the ClassroomTeacher view lists only each Section’s id and number', async () => {
      // Given a Classroom with two Sections
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher);
      const inputFirst = await createSection(inputTeacher, inputId);
      const inputSecond = await createSection(inputTeacher, inputId);
      // When the Classroom is opened
      // Then its Sections come by number, without their details
      expect(await listSectionSummaries(inputTeacher, inputId)).toEqual([
        { id: inputFirst.id, number: 1 },
        { id: inputSecond.id, number: 2 },
      ]);
    });

    it('starts at 1 in every Classroom', async () => {
      // Given a Classroom with a Section
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher);
      const inputOtherId = await createClassroom(inputTeacher);
      await createSection(inputTeacher, inputId);
      // When a Section is created in another Classroom
      const actualSection = await createSection(inputTeacher, inputOtherId);
      // Then it is Section 1 there
      expect(actualSection.number).toBe(1);
    });

    it('parallel creates get different numbers', async () => {
      // Given a Classroom
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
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
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher);
      const inputOtherId = await createClassroom(inputTeacher);
      queueJoinCodes('AAAAA');
      await createSection(inputTeacher, inputId);
      queueJoinCodes('AAAAA', 'BBBBB');
      // When a Section is created in another Classroom
      const actualSection = await createSection(inputTeacher, inputOtherId);
      // Then it gets the fresh code
      expect(actualSection).toMatchObject({ number: 1, joinCode: 'BBBBB' });
    });

    it('gives up with a 500 when every code is already used', async () => {
      // Given a Section, and a generator that keeps repeating its code
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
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

  describe('GET /classrooms/:id/sections', () => {
    /** Lists a ClassroomTeacher as a Section teacher of that Section. */
    async function addSectionTeacher(
      inputDevice: TestAgent,
      classroomId: number,
      sectionNumber: number,
      userId: number,
    ): Promise<void> {
      await inputDevice
        .post(
          `/api/classrooms/${classroomId}/sections/${sectionNumber}/teachers`,
        )
        .send({ userId })
        .expect(200);
    }

    /** How many database queries one request for the list sends. */
    async function countListQueries(
      inputDevice: TestAgent,
      classroomId: number,
    ): Promise<number> {
      const mockQuery = jest.spyOn(PostgresClient.prototype, 'query');
      await inputDevice
        .get(`/api/classrooms/${classroomId}/sections`)
        .expect(200);
      const queryCount = mockQuery.mock.calls.length;
      mockQuery.mockRestore();
      return queryCount;
    }

    it('lists every Section by number, each with its details', async () => {
      // Given a Classroom with two Sections, a Student in Section 1, and two ClassroomTeachers
      const {
        teacher: inputOwner,
        classroomId: inputId,
        sections: [inputFirst, inputSecond],
      } = await setUpClassroom(e2e, MINIMAL_CLASSROOM, 2);
      const inputColleague = await signInClassroomTeacher(
        e2e,
        COLLEAGUE_EMAIL,
        inputId,
      );
      const inputOwnerId = await getUserId(inputOwner);
      const inputColleagueId = await getUserId(inputColleague);
      // And both listed on Section 1, the colleague first, and joining closed there
      await addSectionTeacher(inputOwner, inputId, 1, inputColleagueId);
      await addSectionTeacher(inputOwner, inputId, 1, inputOwnerId);
      await inputOwner
        .patch(`/api/classrooms/${inputId}/sections/1`)
        .send({ joiningOpen: false })
        .expect(200);
      // And another Classroom with a Section
      const inputOtherId = await createClassroom(inputOwner);
      await createSection(inputOwner, inputOtherId);
      // When a ClassroomTeacher lists the Sections
      const actualResponse = await inputOwner
        .get(`/api/classrooms/${inputId}/sections`)
        .expect(200);
      // Then both come by number with exactly these details, and no other Classroom's
      expect(actualResponse.body).toEqual([
        {
          id: inputFirst.id,
          number: 1,
          joinCode: inputFirst.joinCode,
          joiningOpen: false,
          studentCount: 1,
          sectionTeachers: [
            {
              userId: inputColleagueId,
              name: expect.any(String) as unknown,
              email: COLLEAGUE_EMAIL,
              avatarUrl: expect.any(String) as unknown,
            },
            {
              userId: inputOwnerId,
              name: expect.any(String) as unknown,
              email: TEACHER_EMAIL,
              avatarUrl: expect.any(String) as unknown,
            },
          ],
        },
        {
          id: inputSecond.id,
          number: 2,
          joinCode: inputSecond.joinCode,
          joiningOpen: true,
          studentCount: 0,
          sectionTeachers: [],
        },
      ]);
    });

    it('a Classroom without Sections gives an empty list', async () => {
      // Given a Classroom without Sections
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher);
      // When its ClassroomTeacher lists them
      const actualResponse = await inputTeacher
        .get(`/api/classrooms/${inputId}/sections`)
        .expect(200);
      // Then the list is empty
      expect(actualResponse.body).toEqual([]);
    });

    it('sends as many database queries for four Sections as for one', async () => {
      // Given a Classroom with one Section, which lists its owner
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher);
      const inputUserId = await getUserId(inputTeacher);
      await createSection(inputTeacher, inputId);
      await addSectionTeacher(inputTeacher, inputId, 1, inputUserId);
      // And no cron job that could send its own queries meanwhile
      for (const inputCronJob of e2e.app
        .get(SchedulerRegistry)
        .getCronJobs()
        .values()) {
        await inputCronJob.stop();
      }
      const expectedCount = await countListQueries(inputTeacher, inputId);
      // When it has three more
      for (const inputNumber of [2, 3, 4]) {
        await createSection(inputTeacher, inputId);
        await addSectionTeacher(
          inputTeacher,
          inputId,
          inputNumber,
          inputUserId,
        );
      }
      // Then listing them takes no more queries
      expect(expectedCount).toBeGreaterThan(0);
      expect(await countListQueries(inputTeacher, inputId)).toBe(expectedCount);
    });
  });

  describe('PATCH /classrooms/:id/sections/:sectionNumber', () => {
    it('closes and reopens joining for that Section only', async () => {
      // Given a Classroom with two Sections
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputTeacher);
      await createSection(inputTeacher, inputId);
      await createSection(inputTeacher, inputId);
      async function getJoiningOpen(): Promise<readonly boolean[]> {
        const actualSections = await getSections(inputTeacher, inputId);
        return actualSections.map(({ joiningOpen }) => joiningOpen);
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
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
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
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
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
        const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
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
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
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
      const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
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

  describe('POST /classrooms/:id/sections/:sectionNumber/teachers', () => {
    it('lists several ClassroomTeachers on that Section only, in the order they were added', async () => {
      // Given a Classroom with two Sections and two ClassroomTeachers
      const inputOwner = await signInTeacher(e2e, TEACHER_EMAIL, 'Somsak T.');
      const inputId = await createClassroom(inputOwner);
      await createSection(inputOwner, inputId);
      await createSection(inputOwner, inputId);
      const inputColleague = await signInClassroomTeacher(
        e2e,
        COLLEAGUE_EMAIL,
        inputId,
      );
      const inputOwnerId = await getUserId(inputOwner);
      const inputColleagueId = await getUserId(inputColleague);
      // When both are listed on Section 2, the colleague first
      const actualResponse = await inputOwner
        .post(`/api/classrooms/${inputId}/sections/2/teachers`)
        .send({ userId: inputColleagueId })
        .expect(200);
      await inputOwner
        .post(`/api/classrooms/${inputId}/sections/2/teachers`)
        .send({ userId: inputOwnerId })
        .expect(200);
      // Then opening that Section shows them there, and the answer has no body
      expect(actualResponse.text).toBe('');
      const [actualFirst, actualSecond] = await getSections(
        inputOwner,
        inputId,
      );
      expect(actualFirst?.sectionTeachers).toEqual([]);
      expect(actualSecond?.sectionTeachers).toEqual([
        {
          userId: inputColleagueId,
          name: expect.any(String) as unknown,
          email: COLLEAGUE_EMAIL,
          avatarUrl: expect.any(String) as unknown,
        },
        {
          userId: inputOwnerId,
          name: 'Somsak T.',
          email: TEACHER_EMAIL,
          avatarUrl: expect.any(String) as unknown,
        },
      ]);
    });

    it('refuses a Teacher of another Classroom, a Student and a missing User with NOT_A_CLASSROOM_TEACHER', async () => {
      // Given a Section, a ClassroomTeacher of another Classroom only, and a Student
      const inputOwner = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputOwner);
      await createSection(inputOwner, inputId);
      const inputOutsider = await signInTeacher(e2e, OUTSIDER_EMAIL);
      await createClassroom(inputOutsider);
      const inputStudent = await signInStudent(e2e, STUDENT_EMAIL);
      const inputUserIds = [
        await getUserId(inputOutsider),
        await getUserId(inputStudent),
        999,
      ];
      // When each is listed on the Section
      // Then it is refused, and nobody is listed
      for (const inputUserId of inputUserIds) {
        await expectErrorCode(
          inputOwner
            .post(`/api/classrooms/${inputId}/sections/1/teachers`)
            .send({ userId: inputUserId }),
          422,
          'NOT_A_CLASSROOM_TEACHER',
        );
      }
      expect(await getSections(inputOwner, inputId)).toMatchObject([
        { sectionTeachers: [] },
      ]);
    });

    it('answers SECTION_NOT_FOUND before NOT_A_CLASSROOM_TEACHER', async () => {
      // Given a Classroom with no Section
      const inputOwner = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputOwner);
      // When a missing User is listed on a missing Section
      // Then the Section is what is not found
      await expectErrorCode(
        inputOwner
          .post(`/api/classrooms/${inputId}/sections/1/teachers`)
          .send({ userId: 999 }),
        404,
        'SECTION_NOT_FOUND',
      );
    });

    it.each([
      ['no body', undefined],
      ['no userId', {}],
      ['a string', { userId: '1' }],
      ['a userId above int4', { userId: 2_147_483_648 }],
    ])('refuses %s', async (_label, inputBody) => {
      // Given a Section
      const inputOwner = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputOwner);
      await createSection(inputOwner, inputId);
      // When someone is listed with that body
      // Then it is refused
      await inputOwner
        .post(`/api/classrooms/${inputId}/sections/1/teachers`)
        .send(inputBody)
        .expect(400);
    });

    it('listing someone again, even at the same moment, changes nothing', async () => {
      // Given a Section
      const inputOwner = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputOwner);
      await createSection(inputOwner, inputId);
      const inputOwnerId = await getUserId(inputOwner);
      // When the owner lists themselves five times at once, then once more
      const addOwner = (): Test =>
        inputOwner
          .post(`/api/classrooms/${inputId}/sections/1/teachers`)
          .send({ userId: inputOwnerId });
      await Promise.all(
        Array.from({ length: 5 }, () => addOwner().expect(200)),
      );
      await addOwner().expect(200);
      // Then they are listed once
      const [actualSection] = await getSections(inputOwner, inputId);
      expect(actualSection?.sectionTeachers).toHaveLength(1);
    });

    it('listing someone who is leaving, on a Section being removed, works or is refused', async () => {
      // Given a Classroom and a colleague
      const inputOwner = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputColleague = await signInTeacher(e2e, COLLEAGUE_EMAIL);
      const inputColleagueId = await getUserId(inputColleague);
      for (let i = 0; i < 10; i++) {
        const inputId = await createClassroom(inputOwner);
        await createSection(inputOwner, inputId);
        await createSection(inputOwner, inputId);
        await inputOwner
          .post(`/api/classrooms/${inputId}/teachers`)
          .send({ userId: inputColleagueId })
          .expect(200);
        const addColleague = (sectionNumber: number): Test =>
          inputOwner
            .post(
              `/api/classrooms/${inputId}/sections/${sectionNumber}/teachers`,
            )
            .send({ userId: inputColleagueId });
        // When they are listed while they leave and one Section is removed
        const [actualKept, actualRemoved] = await Promise.all([
          addColleague(1),
          addColleague(2),
          inputColleague
            .delete(`/api/classrooms/${inputId}/teachers/${inputColleagueId}`)
            .expect(204),
          inputOwner
            .delete(`/api/classrooms/${inputId}/sections/2`)
            .expect(204),
        ]);
        // Then each add works or is refused, and nobody is left listed
        expect([200, 422]).toContain(actualKept.status);
        expect([200, 404, 422]).toContain(actualRemoved.status);
        expect(await getSections(inputOwner, inputId)).toMatchObject([
          { number: 1, sectionTeachers: [] },
        ]);
      }
    });
  });

  describe('DELETE /classrooms/:id/sections/:sectionNumber/teachers/:userId', () => {
    it('takes one ClassroomTeacher off that Section only, and again is harmless', async () => {
      // Given two ClassroomTeachers listed on Section 1, one of them on Section 2 too
      const inputOwner = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputOwner);
      await createSection(inputOwner, inputId);
      await createSection(inputOwner, inputId);
      const inputColleague = await signInClassroomTeacher(
        e2e,
        COLLEAGUE_EMAIL,
        inputId,
      );
      const inputOwnerId = await getUserId(inputOwner);
      const inputColleagueId = await getUserId(inputColleague);
      for (const [sectionNumber, userId] of [
        [1, inputOwnerId],
        [1, inputColleagueId],
        [2, inputColleagueId],
      ]) {
        await inputOwner
          .post(`/api/classrooms/${inputId}/sections/${sectionNumber}/teachers`)
          .send({ userId })
          .expect(200);
      }
      // When the colleague is removed from Section 1, twice
      for (let i = 0; i < 2; i++) {
        await inputOwner
          .delete(
            `/api/classrooms/${inputId}/sections/1/teachers/${inputColleagueId}`,
          )
          .expect(204);
      }
      // Then only that listing is gone
      expect(await getSections(inputOwner, inputId)).toMatchObject([
        { number: 1, sectionTeachers: [{ userId: inputOwnerId }] },
        { number: 2, sectionTeachers: [{ userId: inputColleagueId }] },
      ]);
    });

    it('refuses a Teacher of another Classroom, a Student and a missing User', async () => {
      // Given a Section, a ClassroomTeacher of another Classroom only, and a Student
      const inputOwner = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputOwner);
      await createSection(inputOwner, inputId);
      const inputOutsider = await signInTeacher(e2e, OUTSIDER_EMAIL);
      await createClassroom(inputOutsider);
      const inputStudent = await signInStudent(e2e, STUDENT_EMAIL);
      const inputUserIds = [
        await getUserId(inputOutsider),
        await getUserId(inputStudent),
        999,
      ];
      // When each is removed from the Section's teacher list
      // Then it is refused
      for (const inputUserId of inputUserIds) {
        await expectErrorCode(
          inputOwner.delete(
            `/api/classrooms/${inputId}/sections/1/teachers/${inputUserId}`,
          ),
          422,
          'NOT_A_CLASSROOM_TEACHER',
        );
      }
    });

    it('refuses a userId above int4', async () => {
      // Given a Section
      const inputOwner = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputOwner);
      await createSection(inputOwner, inputId);
      // When a userId no row can have is removed from its teacher list
      // Then it is refused
      await inputOwner
        .delete(`/api/classrooms/${inputId}/sections/1/teachers/2147483648`)
        .expect(400);
    });
  });

  it.each([
    ['removed by the owner', TEACHER_EMAIL],
    ['leaving', COLLEAGUE_EMAIL],
  ])(
    'a ClassroomTeacher disappears from every Section teacher list of that Classroom only: %s',
    async (_label, inputRemoverEmail) => {
      // Given a colleague listed on both Sections of one Classroom and on a Section of another
      const inputOwner = await signInTeacher(e2e, TEACHER_EMAIL);
      const inputId = await createClassroom(inputOwner);
      const inputOtherId = await createClassroom(inputOwner);
      await createSection(inputOwner, inputId);
      await createSection(inputOwner, inputId);
      await createSection(inputOwner, inputOtherId);
      const inputColleague = await signInClassroomTeacher(
        e2e,
        COLLEAGUE_EMAIL,
        inputId,
      );
      const inputColleagueId = await getUserId(inputColleague);
      const inputOwnerId = await getUserId(inputOwner);
      await inputOwner
        .post(`/api/classrooms/${inputOtherId}/teachers`)
        .send({ userId: inputColleagueId })
        .expect(200);
      for (const [classroomId, sectionNumber, userId] of [
        [inputId, 1, inputOwnerId],
        [inputId, 1, inputColleagueId],
        [inputId, 2, inputColleagueId],
        [inputOtherId, 1, inputColleagueId],
      ]) {
        await inputOwner
          .post(
            `/api/classrooms/${classroomId}/sections/${sectionNumber}/teachers`,
          )
          .send({ userId })
          .expect(200);
      }
      // When they leave the first Classroom or are removed from it
      const inputDevice =
        inputRemoverEmail === TEACHER_EMAIL ? inputOwner : inputColleague;
      await inputDevice
        .delete(`/api/classrooms/${inputId}/teachers/${inputColleagueId}`)
        .expect(204);
      // Then no Section there lists them, and the other Classroom still does
      expect(await getSections(inputOwner, inputId)).toMatchObject([
        { number: 1, sectionTeachers: [{ userId: inputOwnerId }] },
        { number: 2, sectionTeachers: [] },
      ]);
      expect(await getSections(inputOwner, inputOtherId)).toMatchObject([
        { sectionTeachers: [{ userId: inputColleagueId }] },
      ]);
      // When they are added to the first Classroom again
      await inputOwner
        .post(`/api/classrooms/${inputId}/teachers`)
        .send({ userId: inputColleagueId })
        .expect(200);
      // Then their old listings do not come back
      expect(await getSections(inputOwner, inputId)).toMatchObject([
        { number: 1, sectionTeachers: [{ userId: inputOwnerId }] },
        { number: 2, sectionTeachers: [] },
      ]);
    },
  );

  it('deleting a Classroom frees its Sections’ Join codes', async () => {
    // Given a Classroom with a Section
    const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
    const inputId = await createClassroom(inputTeacher);
    queueJoinCodes('AAAAA');
    await createSection(inputTeacher, inputId);
    // When the owner deletes the Classroom
    await inputTeacher.delete(`/api/classrooms/${inputId}`).expect(204);
    // Then another Classroom's Section can get that code
    const inputOtherId = await createClassroom(inputTeacher);
    queueJoinCodes('AAAAA');
    const actualSection = await createSection(inputTeacher, inputOtherId);
    expect(actualSection).toMatchObject({ joinCode: 'AAAAA' });
  });

  describe('every Section action', () => {
    /** The User who signs in first in each test, the Classroom owner: ids restart at 1 in `resetState`. */
    const FIRST_USER_ID = 1;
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
        'opening',
        200,
        (device, classroomId, sectionNumber) =>
          device.get(
            `/api/classrooms/${classroomId}/sections/${sectionNumber}`,
          ),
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
      [
        'adding a Section teacher',
        200,
        (device, classroomId, sectionNumber) =>
          device
            .post(
              `/api/classrooms/${classroomId}/sections/${sectionNumber}/teachers`,
            )
            .send({ userId: FIRST_USER_ID }),
      ],
      [
        'removing a Section teacher',
        204,
        (device, classroomId, sectionNumber) =>
          device.delete(
            `/api/classrooms/${classroomId}/sections/${sectionNumber}/teachers/${FIRST_USER_ID}`,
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
      [
        'listing',
        200,
        (device, classroomId) =>
          device.get(`/api/classrooms/${classroomId}/sections`),
      ],
      ...sectionActions,
    ];

    it.each(sectionActions)(
      '%s: a number with no Section in this Classroom gets SECTION_NOT_FOUND',
      async (_label, _status, sendRequest) => {
        // Given a Classroom whose Section 1 was removed, and another that has Sections 1 and 2
        const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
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
      '%s: a ClassroomTeacher who is neither the owner nor listed may, while the Classroom is closed',
      async (_label, expectedStatus, sendRequest) => {
        // Given a closed Classroom whose Section lists only its owner, and a second ClassroomTeacher
        const inputOwner = await signInTeacher(e2e, TEACHER_EMAIL);
        const inputId = await createClassroom(inputOwner);
        await createSection(inputOwner, inputId);
        const inputColleague = await signInClassroomTeacher(
          e2e,
          COLLEAGUE_EMAIL,
          inputId,
        );
        await inputOwner
          .post(`/api/classrooms/${inputId}/sections/1/teachers`)
          .send({ userId: FIRST_USER_ID })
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
        // Given a Classroom whose Section lists its owner, an outsider Teacher and a Student
        const inputOwner = await signInTeacher(e2e, TEACHER_EMAIL);
        const inputId = await createClassroom(inputOwner);
        await createSection(inputOwner, inputId);
        await inputOwner
          .post(`/api/classrooms/${inputId}/sections/1/teachers`)
          .send({ userId: FIRST_USER_ID })
          .expect(200);
        const expectedSections = await getSections(inputOwner, inputId);
        const inputOutsider = await signInTeacher(e2e, OUTSIDER_EMAIL);
        const inputStudent = await signInStudent(e2e, STUDENT_EMAIL);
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
        expect(await getSections(inputOwner, inputId)).toEqual(
          expectedSections,
        );
      },
    );
  });
});
