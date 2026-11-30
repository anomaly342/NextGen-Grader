/** How many characters a Join code has. */
export const JOIN_CODE_LENGTH = 5;

/** 31 letters and digits a Join code is made of, without look-alikes (0, O, 1, I, L). */
export const JOIN_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** How many times a Section write is tried when its number or Join code is already taken. */
export const SECTION_WRITE_MAX_ATTEMPTS = 10;

/** The unique constraint that gives a Section number to one Section of a Classroom. */
export const SECTION_NUMBER_UNIQUE_CONSTRAINT =
  'Section_classroomId_number_key';

/** The unique constraint that keeps a Join code unique across every Section. */
export const JOIN_CODE_UNIQUE_CONSTRAINT = 'Section_joinCode_key';

/** The foreign key from a Section teacher listing to its Section. */
export const SECTION_TEACHER_SECTION_FOREIGN_KEY =
  'SectionTeacher_sectionId_fkey';

/** The foreign key from a Section teacher listing to the ClassroomTeacher it names. */
export const SECTION_TEACHER_TEACHER_FOREIGN_KEY =
  'SectionTeacher_classroomTeacherId_fkey';
