import type { Field } from '../ui';
export const T_STATUS: [string, string][] = [['active', 'Active'], ['on_leave', 'On leave'], ['inactive', 'Inactive']];
export const S_STATUS: [string, string][] = [['active', 'Active'], ['on_hold', 'On hold'], ['inactive', 'Inactive']];
export const STAGES: [string, string][] = [['inquiry', 'New Inquiry'], ['new', 'Form Filled'], ['demo_booked', 'Demo Schedule'], ['later_demo', 'Later Demo Schedule'], ['demo_done', 'Demo Completed'], ['scenario', 'Scenario Situations'], ['no_response', 'No Response'], ['finance', 'Convert to Finance'], ['converted', 'Enrolled'], ['not_joining', 'Not Continuing']];
export const C_STATE: [string, string][] = [['continuing', 'Continuing'], ['holiday', 'Student on holiday'], ['paused', 'Classes paused'], ['stopped', 'Not continuing']];
/** Why a student is still in this stage, or why they left */
export const REASONS: Record<string, string[]> = {
  '': ['Parent did not pick up', 'Parent asked for more time', 'No tutor free at their time', 'Waiting for their preferred time', 'Course not available now', 'Fees being discussed', 'Student is travelling', 'Exams at school'],
  not_joining: ['Fees are high', 'Timing does not suit', 'Joined another academy', 'Child is not interested', 'Did not like the demo', 'Parent stopped replying', 'Only asking for details', 'Filled the form by mistake'],
  inactive: ['Course completed', 'Fees are high', 'Timing does not suit', 'Child lost interest', 'Exams or school work', 'Moved to another academy', 'Not happy with the class', 'Family or health reason'],
};
/** Moving a student here always needs a reason */
export const NEEDS_REASON = ['later_demo', 'scenario', 'no_response', 'not_joining'];
export const inFinance = (a: any) => a.stage === 'finance' || a.finance_open;
export const enrolled = (a: any) => a?.stage === 'converted';
/** Stages where someone may still need to call the parent on a chosen date */
export const WAITING = ['demo_done', 'later_demo', 'no_response', 'scenario'];
export const toFollow = (a: any) => a.stage === 'demo_done' || (WAITING.includes(a.stage) && !!a.follow_up_date);
export const D_STATUS: [string, string][] = [['booked', 'Booked'], ['completed', 'Completed'], ['no_show', 'Did not attend'], ['moved', 'Moved'], ['cancelled', 'Cancelled']];
export const C_STATUS: [string, string][] = [['scheduled', 'Not reviewed'], ['conducted', 'Conducted'], ['not_conducted', 'Not conducted'], ['rescheduled', 'Rescheduled'], ['cancelled', 'Cancelled']];
export const HW: [string, string][] = [['none', 'No homework'], ['given', 'Given'], ['submitted', 'Submitted'], ['checked', 'Checked']];
export const SOURCE: Record<string, string> = { manual: 'Typed in', zoho_form: 'Zoho Forms', bigin: 'Bigin', import: 'Uploaded' };
export const GENDER: [string, string][] = [['', ''], ['Female', 'Female'], ['Male', 'Male'], ['Other', 'Other']];
export const label = (o: [string, string][], k: string) => o.find((x) => x[0] === k)?.[1] ?? k;
export const phoneOf = (r: any) => r?.phone_father || r?.phone_mother || r?.phone_student || null;
const person: Field[] = [
  { key: 'dob', label: 'Date of birth', type: 'date' }, { key: 'gender', label: 'Gender', type: 'select', options: GENDER }, { key: 'grade', label: 'Grade' }, { key: 'school', label: 'School name' }, { key: 'email', label: 'Student email' },
  { key: 'country', label: 'Country', type: 'country' }, { key: 'state', label: 'State' }, { key: 'city', label: 'City or region' }, { key: 'timezone', label: 'Time zone', type: 'tz' },
  { key: 'parent_name', label: 'Parent name' }, { key: 'parent_email', label: 'Parent email' }, { key: 'phone_father', label: 'Mobile, father' }, { key: 'phone_mother', label: 'Mobile, mother' }, { key: 'phone_student', label: 'Mobile, student' },
  { key: 'address', label: 'Address', full: true },
];
export const studentFields: Field[] = [{ key: 'name', label: 'Student name', required: true }, { key: 'code', label: 'Unique ID (CAS)' }, ...person, { key: 'status', label: 'Status', type: 'select', options: S_STATUS, hint: 'Inactive needs a reason and a date, and frees the weekly slots' }, { key: 'start_date', label: 'Start date', type: 'date' }, { key: 'end_date', label: 'Inactive since', type: 'date' }, { key: 'inactive_reason', label: 'Reason for inactive', list: REASONS.inactive }, { key: 'notes', label: 'Notes', type: 'area' }];
export const admissionFields = (subjects: string[]): Field[] => [{ key: 'student_name', label: 'Student name', required: true }, { key: 'subject', label: 'Subject', list: subjects }, ...person, { key: 'notes', label: 'Notes', type: 'area' }];
export const tutorFields = (subjects: string[]): Field[] => [
  { key: 'name', label: 'Name', required: true }, { key: 'code', label: 'Co-worker ID' }, { key: 'phone', label: 'Mobile' }, { key: 'email', label: 'Email' }, { key: 'gender', label: 'Gender', type: 'select', options: GENDER }, { key: 'status', label: 'Status', type: 'select', options: T_STATUS },
  { key: 'country', label: 'Country', type: 'country' }, { key: 'timezone', label: 'Time zone', type: 'tz', required: true }, { key: 'subjects', label: 'Teaches', type: 'multi', list: subjects }, { key: 'meeting_link', label: 'Class link', full: true }, { key: 'notes', label: 'Notes', type: 'area' },
];
/** From the employee database format. Tutors fill the first group on their form; the office fills the second. */
export const privateFields: Field[] = [
  { key: 'dob', label: 'Date of birth', type: 'date' }, { key: 'qualification', label: 'Highest qualification' }, { key: 'father_name', label: 'Father’s full name' }, { key: 'pan', label: 'PAN number' }, { key: 'aadhaar', label: 'Aadhaar number' },
  { key: 'bank_name', label: 'Bank name' }, { key: 'bank_branch', label: 'Bank branch' }, { key: 'bank_account', label: 'Bank account number' }, { key: 'ifsc', label: 'IFSC code' }, { key: 'uan', label: 'UAN' }, { key: 'esi', label: 'ESI number' },
  { key: 'address', label: 'Address', full: true }, { key: 'pincode', label: 'Pincode' }, { key: 'state', label: 'State' }, { key: 'district', label: 'District' }, { key: 'locality', label: 'Locality' },
];
export const officeFields: Field[] = [
  { key: 'role', label: 'Role', list: ['Full Time Tutor', 'Part Time Tutor'] }, { key: 'commitment_hours', label: 'Commitment hours' }, { key: 'enrolment_date', label: 'Enrolment date', type: 'date' }, { key: 'raise_date', label: 'Raise date', type: 'date' }, { key: 'contract_expiry', label: 'Contract expiry', type: 'date' }, { key: 'salary', label: 'Salary' }, { key: 'reviewer', label: 'Reviewer' },
];
