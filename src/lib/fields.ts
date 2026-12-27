import type { Field } from '../ui';
export const T_STATUS: [string, string][] = [['active', 'Active'], ['on_leave', 'On leave'], ['inactive', 'Inactive']];
export const S_STATUS: [string, string][] = [['active', 'Active'], ['on_hold', 'On hold'], ['inactive', 'Inactive']];
export const STAGES: [string, string][] = [['new', 'New'], ['demo_scheduled', 'Demo booked'], ['demo_done', 'Demo done'], ['assigned', 'Assigned'], ['lost', 'Not joining']];
export const C_STATUS: [string, string][] = [['scheduled', 'Not marked'], ['conducted', 'Conducted'], ['student_absent', 'Student absent'], ['tutor_absent', 'Tutor absent'], ['rescheduled', 'Rescheduled'], ['cancelled', 'Cancelled']];
export const HW: [string, string][] = [['none', 'No homework'], ['given', 'Given'], ['submitted', 'Submitted'], ['checked', 'Checked']];
export const label = (o: [string, string][], k: string) => o.find((x) => x[0] === k)?.[1] ?? k;
export const tutorFields: Field[] = [
  { key: 'name', label: 'Name', required: true }, { key: 'code', label: 'Tutor ID' }, { key: 'phone', label: 'Phone' }, { key: 'email', label: 'Email' },
  { key: 'country', label: 'Country', type: 'country' }, { key: 'timezone', label: 'Time zone', type: 'tz', required: true },
  { key: 'courses', label: 'Teaches', hint: 'Separate with commas' }, { key: 'status', label: 'Status', type: 'select', options: T_STATUS },
  { key: 'meeting_link', label: 'Class link', full: true }, { key: 'notes', label: 'Notes', type: 'area' },
];
export const studentFields = (tutors: [string, string][], courses: string[]): Field[] => [
  { key: 'name', label: 'Student name', required: true }, { key: 'code', label: 'CAS ID' }, { key: 'parent_name', label: 'Parent name' }, { key: 'phone', label: 'Phone' },
  { key: 'email', label: 'Email' }, { key: 'grade', label: 'Grade' }, { key: 'country', label: 'Country', type: 'country' }, { key: 'timezone', label: 'Time zone', type: 'tz', required: true },
  { key: 'course', label: 'Course', list: courses }, { key: 'level', label: 'Level' }, { key: 'tutor_id', label: 'Tutor', type: 'select', options: [['', 'No tutor yet'], ...tutors] },
  { key: 'status', label: 'Status', type: 'select', options: S_STATUS, hint: 'Setting Inactive frees the student’s slots' }, { key: 'start_date', label: 'Start date', type: 'date' }, { key: 'end_date', label: 'End date', type: 'date' },
  { key: 'notes', label: 'Notes', type: 'area' },
];
export const admissionFields = (courses: string[]): Field[] => [
  { key: 'student_name', label: 'Student name', required: true }, { key: 'parent_name', label: 'Parent name' }, { key: 'phone', label: 'Phone' }, { key: 'email', label: 'Email' },
  { key: 'country', label: 'Country', type: 'country' }, { key: 'timezone', label: 'Time zone', type: 'tz' }, { key: 'course', label: 'Course', list: courses }, { key: 'grade', label: 'Grade' },
  { key: 'preferred_days', label: 'Preferred days (student’s side)', type: 'days' }, { key: 'preferred_time', label: 'Preferred time (student’s local time)', type: 'time' },
  { key: 'notes', label: 'Notes', type: 'area' },
];
