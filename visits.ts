// The well-child visit schedule for the first 3 years, from the Bright Futures/AAP
// "Periodicity Schedule" (aap.org/periodicityschedule). Pediatricians may schedule
// differently, so the app presents this as a general guide.

export type Visit = {
  id: string;
  name: string; // "2-month visit"
  months: number; // baby's age at the visit, in months (the newborn check uses days instead)
  days?: number; // only for the newborn check
  expect: string[]; // what usually happens, beyond the basics every visit has
};

// Every visit in the first years includes these
export const EVERY_VISIT = [
  'Weight, length, and head size measured and plotted on a growth chart',
  'A full physical exam',
  'Questions about feeding, sleep, diapers, and safety',
  "A talk about your baby's development and milestones",
  'Any vaccines that are due. Ask your pediatrician which ones',
];

export const VISITS: Visit[] = [
  {
    id: 'newborn',
    name: 'Newborn check',
    months: 0,
    days: 4,
    expect: [
      'Usually 3 to 5 days after birth, or within 2 to 3 days of leaving the hospital',
      'Weight compared with birth weight',
      'A look at feeding: latch, how often, and wet and dirty diapers',
      'A jaundice (bilirubin) check',
    ],
  },
  {
    id: '1m',
    name: '1-month visit',
    months: 1,
    expect: ['A short questionnaire for mom about postpartum depression'],
  },
  {
    id: '2m',
    name: '2-month visit',
    months: 2,
    expect: ['A short questionnaire for mom about postpartum depression'],
  },
  {
    id: '4m',
    name: '4-month visit',
    months: 4,
    expect: ['A short questionnaire for mom about postpartum depression'],
  },
  {
    id: '6m',
    name: '6-month visit',
    months: 6,
    expect: [
      'A short questionnaire for mom about postpartum depression',
      'Talk about starting solid foods',
      'A check on teeth and oral health',
    ],
  },
  {
    id: '9m',
    name: '9-month visit',
    months: 9,
    expect: ['A developmental screening questionnaire'],
  },
  {
    id: '12m',
    name: '12-month visit',
    months: 12,
    expect: ['A blood test for anemia', 'Lead screening, depending on risk and where you live'],
  },
  { id: '15m', name: '15-month visit', months: 15, expect: [] },
  {
    id: '18m',
    name: '18-month visit',
    months: 18,
    expect: ['A developmental screening questionnaire', 'An autism screening questionnaire'],
  },
  {
    id: '24m',
    name: '2-year visit',
    months: 24,
    expect: [
      'An autism screening questionnaire',
      'Lead screening, depending on risk and where you live',
    ],
  },
  {
    id: '30m',
    name: '2½-year visit',
    months: 30,
    expect: ['A developmental screening questionnaire'],
  },
  { id: '36m', name: '3-year visit', months: 36, expect: ['A vision check'] },
];

// The date a visit is due, given the baby's birthday
export function visitDate(visit: Visit, birthday: number) {
  const birth = new Date(birthday);
  if (visit.days !== undefined) {
    return new Date(birth.getFullYear(), birth.getMonth(), birth.getDate() + visit.days).getTime();
  }
  // Same day of the month, or the month's last day if it's shorter (Jan 31 + 1 month = Feb 28)
  const target = new Date(birth.getFullYear(), birth.getMonth() + visit.months, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(birth.getDate(), lastDay));
  return target.getTime();
}

export const VISIT_LINKS = {
  wellChild:
    'https://www.healthychildren.org/English/family-life/health-management/Pages/Well-Child-Care-A-Check-Up-for-Success.aspx',
  aapVaccines:
    'https://www.healthychildren.org/English/safety-prevention/immunizations/Pages/Recommended-Immunization-Schedules.aspx',
  cdcVaccines: 'https://www.cdc.gov/vaccines/hcp/imz-schedules/child-adolescent-age.html',
};
