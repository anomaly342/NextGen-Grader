import type TestAgent from 'supertest/lib/agent';
import type { SectionDto } from '@/classrooms/sections/dto';
import { createClassroom } from './create-classroom.util';
import { createSection } from './create-section.util';
import { MINIMAL_CLASSROOM } from './e2e-data.constants';
import { getUserId } from './get-user-id.util';
import type { E2eApp } from './interfaces';
import { signInStudent } from './sign-in-student.util';
import { signInTeacher } from './sign-in-teacher.util';

/** A Teacher's Classroom with `sectionCount` Sections and a Student in Section 1. */
export async function setUpClassroom(
  e2e: E2eApp,
  inputClassroom: object = MINIMAL_CLASSROOM,
  sectionCount = 1,
): Promise<{
  teacher: TestAgent;
  classroomId: number;
  sections: SectionDto[];
  student: TestAgent;
  studentId: number;
}> {
  const teacher = await signInTeacher(e2e, 'somsak.t@kmutnb.ac.th');
  const classroomId = await createClassroom(teacher, inputClassroom);
  const sections: SectionDto[] = [];
  for (let i = 0; i < sectionCount; i += 1) {
    const section = await createSection(teacher, classroomId);
    sections.push(section);
  }
  const student = await signInStudent(e2e, 's6601012345678@email.kmutnb.ac.th');
  await student
    .post('/api/classrooms/join')
    .send({ joinCode: sections[0].joinCode })
    .expect(201);
  return {
    teacher,
    classroomId,
    sections,
    student,
    studentId: await getUserId(student),
  };
}
