import type { Role } from '@repo/prisma';
import request from 'supertest';
import type TestAgent from 'supertest/lib/agent';
import { PrismaService } from '@/prisma/prisma.service';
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
const OWNER_EMAIL = 'owner.t@kmutnb.ac.th';
const STUDENT_EMAIL = 's6601012345678@email.kmutnb.ac.th';

/** Classrooms 1 to 5 (their ids), each sort in a different order; 2 and 4 tie in every sort. */
const SORTABLE_CLASSROOMS = [
  {
    courseCode: 'CCC',
    name: 'Beta',
    academicYear: 2568,
    semester: 'SUMMER',
    joinedAt: '2026-06-01T03:00:00.000Z',
  },
  {
    courseCode: 'AAA',
    name: 'Gamma',
    academicYear: 2569,
    semester: 'FIRST',
    joinedAt: '2026-06-05T03:00:00.000Z',
  },
  {
    courseCode: 'BBB',
    name: 'Alpha',
    academicYear: 2569,
    semester: 'SECOND',
    joinedAt: '2026-06-03T03:00:00.000Z',
  },
  {
    courseCode: 'AAA',
    name: 'Gamma',
    academicYear: 2569,
    semester: 'FIRST',
    joinedAt: '2026-06-05T03:00:00.000Z',
  },
  {
    courseCode: 'DDD',
    name: 'Delta',
    academicYear: 2569,
    semester: 'SUMMER',
    joinedAt: '2026-06-07T03:00:00.000Z',
  },
] as const;

describe('GET /classrooms (e2e)', () => {
  let e2e: E2eApp;

  /** A signed-in Teacher or Student in all of SORTABLE_CLASSROOMS, joined last to first so membership ids run against Classroom ids. */
  const signInSortableMember = async (inputRole: Role): Promise<TestAgent> => {
    const inputOwner = await signInTeacher(e2e, OWNER_EMAIL);
    const inputMember =
      inputRole === 'TEACHER'
        ? await signInTeacher(e2e, TEACHER_EMAIL)
        : await signInStudent(e2e, STUDENT_EMAIL);
    const userId = await getUserId(inputMember);
    const prismaService = e2e.app.get(PrismaService);
    const inputMemberships = [];
    for (const { joinedAt, ...body } of SORTABLE_CLASSROOMS) {
      const classroomId = await createClassroom(inputOwner, body);
      const { id: sectionId } = await createSection(inputOwner, classroomId);
      inputMemberships.unshift({ classroomId, sectionId, joinedAt });
    }
    for (const { classroomId, sectionId, joinedAt } of inputMemberships) {
      const membership = { classroomId, userId, createdAt: new Date(joinedAt) };
      if (inputRole === 'TEACHER') {
        await prismaService.ClassroomTeacher.create(membership);
      } else {
        await prismaService.Enrollment.create({ ...membership, sectionId });
      }
    }
    return inputMember;
  };

  /** The ids of the Classrooms listed for that query. */
  const listIds = async (
    inputMember: TestAgent,
    inputQuery: object,
  ): Promise<number[]> => {
    const { body } = (await inputMember
      .get('/api/classrooms')
      .query(inputQuery)
      .expect(200)) as { body: { items: { id: number }[] } };
    return body.items.map(({ id }) => id);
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

  it('shows a Teacher exactly the Classrooms where they are a ClassroomTeacher, with when they became one', async () => {
    // Given a Teacher added to another Teacher's Classroom, and one they are not in
    const inputOwner = await signInTeacher(e2e, OWNER_EMAIL);
    const inputId = await createClassroom(inputOwner);
    await createClassroom(inputOwner);
    const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
    const inputTeacherId = await getUserId(inputTeacher);
    await e2e.app.get(PrismaService).ClassroomTeacher.create({
      classroomId: inputId,
      userId: inputTeacherId,
      createdAt: new Date('2026-06-15T03:00:00.000Z'),
    });
    // When they list their Classrooms
    const actualResponse = await inputTeacher
      .get('/api/classrooms')
      .expect(200);
    // Then only that Classroom is there, on the default page
    expect(actualResponse.body).toEqual({
      items: [
        {
          id: inputId,
          ...MINIMAL_CLASSROOM,
          language: 'CPP17',
          closedAt: null,
          joinedAt: '2026-06-15T03:00:00.000Z',
        },
      ],
      page: 1,
      pageSize: 20,
      total: 1,
    });
  });

  it('shows a Student exactly the Classrooms where they have an Enrollment, with when they got it', async () => {
    // Given a Student enrolled in Section 2 of one of a Teacher's two Classrooms
    const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
    const inputId = await createClassroom(inputTeacher);
    await createSection(inputTeacher, inputId);
    const inputSection = await createSection(inputTeacher, inputId);
    const inputOtherId = await createClassroom(inputTeacher);
    await createSection(inputTeacher, inputOtherId);
    const inputStudent = await signInStudent(e2e, STUDENT_EMAIL);
    const inputStudentId = await getUserId(inputStudent);
    await e2e.app.get(PrismaService).Enrollment.create({
      classroomId: inputId,
      sectionId: inputSection.id,
      userId: inputStudentId,
      createdAt: new Date('2026-06-20T03:00:00.000Z'),
    });
    // When they list their Classrooms
    const actualResponse = await inputStudent
      .get('/api/classrooms')
      .expect(200);
    // Then only that Classroom is there, with their Section's number besides the fields a Teacher gets
    expect(actualResponse.body).toEqual({
      items: [
        {
          id: inputId,
          ...MINIMAL_CLASSROOM,
          language: 'CPP17',
          closedAt: null,
          joinedAt: '2026-06-20T03:00:00.000Z',
          sectionNumber: 2,
        },
      ],
      page: 1,
      pageSize: 20,
      total: 1,
    });
  });

  it.each(['TEACHER', 'STUDENT'] as const)(
    'sorts by term, newest first, by default (%s)',
    async (inputRole) => {
      // Given a User in Classrooms of several terms
      const inputMember = await signInSortableMember(inputRole);
      // When they list their Classrooms without a query
      const actualIds = await listIds(inputMember, {});
      // Then they run by academic year, semester and id, all descending
      expect(actualIds).toEqual([5, 3, 4, 2, 1]);
    },
  );

  it.each(['TEACHER', 'STUDENT'] as const)(
    'sorts by term, course code, name or join date, either way, with ties by id (%s)',
    async (inputRole) => {
      // Given a User in Classrooms that each sort puts in a different order
      const inputMember = await signInSortableMember(inputRole);
      // When they list them by each sort and order
      const actualOrders: Record<string, number[]> = {};
      for (const inputSort of ['term', 'courseCode', 'name', 'joinedAt']) {
        for (const inputOrder of ['asc', 'desc']) {
          actualOrders[`${inputSort} ${inputOrder}`] = await listIds(
            inputMember,
            { sort: inputSort, order: inputOrder },
          );
        }
      }
      // Then each list is in that order, and the tied Classrooms 2 and 4 follow it too
      expect(actualOrders).toEqual({
        'term asc': [1, 2, 4, 3, 5],
        'term desc': [5, 3, 4, 2, 1],
        'courseCode asc': [2, 4, 3, 1, 5],
        'courseCode desc': [5, 1, 3, 4, 2],
        'name asc': [3, 1, 5, 2, 4],
        'name desc': [4, 2, 5, 1, 3],
        'joinedAt asc': [1, 3, 2, 4, 5],
        'joinedAt desc': [5, 4, 2, 3, 1],
      });
    },
  );

  it.each(['TEACHER', 'STUDENT'] as const)(
    'keeps closed Classrooms in the list, with when they closed (%s)',
    async (inputRole) => {
      // Given a User in five Classrooms, the third of which was closed
      const inputMember = await signInSortableMember(inputRole);
      const inputCloser = await signInClassroomTeacher(
        e2e,
        'closer.t@kmutnb.ac.th',
        3,
      );
      await inputCloser.post('/api/classrooms/3/close').expect(200);
      // When they list their Classrooms
      const actualResponse = await inputMember
        .get('/api/classrooms')
        .expect(200);
      // Then every one is listed, and only the third has a closed time, the server's
      expect(actualResponse.body).toMatchObject({
        items: [
          { id: 5, closedAt: null },
          { id: 3, closedAt: '2026-11-01T09:00:00.000Z' },
          { id: 4, closedAt: null },
          { id: 2, closedAt: null },
          { id: 1, closedAt: null },
        ],
        total: 5,
      });
    },
  );

  it.each(['TEACHER', 'STUDENT'] as const)(
    'leaves closed Classrooms out of the items and the total with includeClosed=false (%s)',
    async (inputRole) => {
      // Given a User in five Classrooms, the third and fifth of which were closed
      const inputMember = await signInSortableMember(inputRole);
      const inputCloser = await signInClassroomTeacher(
        e2e,
        'closer.t@kmutnb.ac.th',
        3,
      );
      await inputCloser.post('/api/classrooms/3/close').expect(200);
      const inputCloserId = await getUserId(inputCloser);
      await e2e.app.get(PrismaService).ClassroomTeacher.create({
        classroomId: 5,
        userId: inputCloserId,
      });
      await inputCloser.post('/api/classrooms/5/close').expect(200);
      // When they list the second page of two without closed Classrooms
      const actualResponse = await inputMember
        .get('/api/classrooms')
        .query({ includeClosed: 'false', pageSize: 2, page: 2 })
        .expect(200);
      // Then the page holds the last of the three open ones, and the total counts only those
      expect(actualResponse.body).toMatchObject({
        items: [{ id: 1, closedAt: null }],
        page: 2,
        pageSize: 2,
        total: 3,
      });
    },
  );

  it.each(['TEACHER', 'STUDENT'] as const)(
    'keeps closed Classrooms in the items and the total with includeClosed=true (%s)',
    async (inputRole) => {
      // Given a User in five Classrooms, the third of which was closed
      const inputMember = await signInSortableMember(inputRole);
      const inputCloser = await signInClassroomTeacher(
        e2e,
        'closer.t@kmutnb.ac.th',
        3,
      );
      await inputCloser.post('/api/classrooms/3/close').expect(200);
      // When they list the first page of two with closed Classrooms
      const actualResponse = await inputMember
        .get('/api/classrooms')
        .query({ includeClosed: 'true', pageSize: 2 })
        .expect(200);
      // Then the closed one is on that page, and the total counts all five
      expect(actualResponse.body).toMatchObject({
        items: [
          { id: 5, closedAt: null },
          { id: 3, closedAt: '2026-11-01T09:00:00.000Z' },
        ],
        page: 1,
        pageSize: 2,
        total: 5,
      });
    },
  );

  it('answers 401 NOT_SIGNED_IN without a session', async () => {
    // Given a device with no session
    // When it lists Classrooms
    // Then it is refused
    await expectErrorCode(
      request(e2e.webHost).get('/api/classrooms'),
      401,
      'NOT_SIGNED_IN',
    );
  });

  it.each([
    { page: '0' },
    { page: '1.5' },
    { page: 'two' },
    { pageSize: '0' },
    { pageSize: '101' },
    { sort: 'createdAt' },
    { sort: '' },
    { order: 'up' },
    { order: '' },
  ])('refuses the query %j', async (inputQuery) => {
    // Given a Teacher
    const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
    // When they list their Classrooms with that query
    // Then it is refused
    await inputTeacher.get('/api/classrooms').query(inputQuery).expect(400);
  });

  it.each(
    (['TEACHER', 'STUDENT'] as const).flatMap((inputRole) =>
      ['', 'yes', 'TRUE', '1', '0'].map((inputValue) => ({
        inputRole,
        inputValue,
      })),
    ),
  )(
    'refuses includeClosed=$inputValue ($inputRole)',
    async ({ inputRole, inputValue }) => {
      // Given a User in Classrooms
      const inputMember = await signInSortableMember(inputRole);
      // When they list them with includeClosed neither true nor false
      // Then it is refused
      await inputMember
        .get('/api/classrooms')
        .query({ includeClosed: inputValue })
        .expect(400);
    },
  );

  it('accepts the largest page size', async () => {
    // Given a Teacher
    const inputTeacher = await signInTeacher(e2e, TEACHER_EMAIL);
    // When they list their Classrooms 100 to a page
    const actualResponse = await inputTeacher
      .get('/api/classrooms')
      .query({ pageSize: 100 })
      .expect(200);
    // Then the page is that big
    expect(actualResponse.body).toEqual({
      items: [],
      page: 1,
      pageSize: 100,
      total: 0,
    });
  });

  it.each(['TEACHER', 'STUDENT'] as const)(
    'returns one page, with the total of every page (%s)',
    async (inputRole) => {
      // Given a User in five Classrooms
      const inputMember = await signInSortableMember(inputRole);
      // When they ask for the second page of three, and for one past the end
      const actualPage = await inputMember
        .get('/api/classrooms')
        .query({ page: 2, pageSize: 3 })
        .expect(200);
      const actualPastEnd = await inputMember
        .get('/api/classrooms')
        .query({ page: 3, pageSize: 3 })
        .expect(200);
      // Then the second holds only the last two, and the one past the end nothing
      const expectedPaging = { pageSize: 3, total: 5 };
      expect(actualPage.body).toEqual({
        ...expectedPaging,
        items: [
          expect.objectContaining({ id: 2 }),
          expect.objectContaining({ id: 1 }),
        ],
        page: 2,
      });
      expect(actualPastEnd.body).toEqual({
        ...expectedPaging,
        items: [],
        page: 3,
      });
    },
  );
});
