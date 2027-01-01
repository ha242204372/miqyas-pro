export const GUIDE_STEPS = [
  {
    id: 1,
    title: "Import your questions",
    body: "Upload a Word, Excel/CSV or digital PDF file. Check each question, then approve it into your academy's private bank.",
    href: "/import",
    cta: "Open Import",
    staffOnly: true,
  },
  {
    id: 2,
    title: "Create a paper",
    body: "Choose class, subject and chapters. Let Miqyas draft the paper or pick questions by hand, then save it.",
    href: "/builder",
    cta: "Open Paper Builder",
    staffOnly: true,
  },
  {
    id: 3,
    title: "Download or print",
    body: "On the paper screen, Save, Download PDF and Print stay visible at the top, on phone and desktop.",
    href: "/papers",
    cta: "Open Saved Papers",
    staffOnly: true,
  },
  {
    id: 4,
    title: "Start an online mock",
    body: "Publish a timed mock from the same questions and share the link with students.",
    href: "/mock",
    cta: "Open Mock Exams",
    staffOnly: false,
  },
] as const;

export function guideStepsForRole(role: string) {
  if (role === "student") {
    return [
      {
        id: 1,
        title: "Open Mock Exams",
        body: "Your teacher publishes timed mocks here. Open one when it is ready.",
        href: "/mock",
        cta: "Open Mock Exams",
        staffOnly: false,
      },
      {
        id: 2,
        title: "Start an online mock",
        body: "Enter the mock and answer each question before the timer ends.",
        href: "/mock",
        cta: "Start a mock",
        staffOnly: false,
      },
      {
        id: 3,
        title: "Read your result",
        body: "After you submit, your score appears on the dashboard.",
        href: "/dashboard#student-results",
        cta: "Open results",
        staffOnly: false,
      },
      {
        id: 4,
        title: "Practise",
        body: "Use Free Practice for extra questions between mocks.",
        href: "/practice",
        cta: "Open Free Practice",
        staffOnly: false,
      },
    ];
  }
  return GUIDE_STEPS.map((step) => ({ ...step }));
}
