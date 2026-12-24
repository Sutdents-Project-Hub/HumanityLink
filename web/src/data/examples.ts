import type { Lang } from '../i18n/format'

/**
 * One-click requests for the front page. Each one is run through the real reader and planner in examples.test.ts,
 * which checks the outcome named here. Dates are relative, so the sentences stay valid.
 */
export interface NeedExample {
  id: 'abroad' | 'local' | 'blocked'
  outcome: 'complete' | 'blocked'
  country: string
  text: Record<Lang, string>
}

export const needExamples: readonly NeedExample[] = [
  {
    id: 'abroad', outcome: 'complete', country: 'KEN',
    text: {
      en: '12 adults in Kisumu, Kenya want to learn to use a computer. They speak Swahili and are free from 13:00 to 17:00. We need 12 laptops within 4 weeks. There is no power and no internet.',
      zh: '基蘇木有 12 位成人想學電腦，他們說斯瓦希里語，下午 1 點到 5 點有空。4 週內需要 12 台筆電，沒有電也沒有網路。',
    },
  },
  {
    id: 'local', outcome: 'complete', country: 'TWN',
    text: {
      en: '3 people in our family in Taipei want to learn to use a computer. We speak Mandarin and are free from 9:00 to 17:00. We need one laptop within 3 weeks. We have power and internet.',
      zh: '我們家在台北，有 3 個人想學電腦，說中文，早上 9 點到下午 5 點有空。3 週內需要 1 台筆電，家裡有電也有網路。',
    },
  },
  {
    id: 'blocked', outcome: 'blocked', country: 'MWI',
    text: {
      en: '30 primary school pupils in Mzuzu, Malawi want to learn to code. They speak Tumbuka and are free from 13:00 to 17:00. We need a room and 4 laptops within 5 weeks. There is no power and no internet.',
      zh: '姆祖祖一所小學有 30 位學生想學寫程式，他們說圖姆布卡語，下午 1 點到 5 點有空。5 週內需要一間教室和 4 台筆電，沒有電也沒有網路。',
    },
  },
]

/** Partners of the demo plan worth letting go first: somebody can replace one of them, and nobody can replace the other. Checked in examples.test.ts. */
export const dropExamples: Readonly<Record<string, readonly string[]>> = {
  school: ['Boston Webcam Classroom', 'Mzuzu Class Companions'],
}
