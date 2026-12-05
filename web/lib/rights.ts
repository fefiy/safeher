// Know your rights (W6.5): plain-language topics and the small set of law articles the
// built-in answerer may cite. DRAFT — every summary must be checked by the legal partner
// (e.g. EWLA) before launch. Only articles we are sure of are cited by number; other
// points are stated generally without an article.

export interface LawArticle {
  id: string;
  law: string;
  article: string;
  title: string;
  summary: string;
}

export const LAW_ARTICLES: LawArticle[] = [
  {
    id: 'const-35',
    law: 'Constitution of the FDRE (1995)',
    article: 'Art. 35',
    title: 'Rights of women',
    summary:
      'Women have equal rights with men, including in marriage. The state must protect women from harmful customs and practices that cause them bodily or mental harm.',
  },
  {
    id: 'cc-620',
    law: 'Criminal Code (Proclamation 414/2004)',
    article: 'Art. 620',
    title: 'Rape',
    summary:
      'Forcing a woman to have sexual intercourse — by violence, threats, or when she cannot resist or refuse — is the crime of rape. The punishment is heavier when the victim is a young girl, when several people commit it, or when it causes serious harm. Marriage is not mentioned as a defence in this article, but the law on rape within marriage is not clear: ask a lawyer about your situation.',
  },
  {
    id: 'cc-564',
    law: 'Criminal Code (Proclamation 414/2004)',
    article: 'Art. 564',
    title: 'Violence against a marriage partner or cohabitant',
    summary:
      'Violence by a husband, wife or partner living together is a crime. It is punished under the general articles on bodily injury. Ethiopia has no separate domestic-violence law; this article is what applies.',
  },
  {
    id: 'cc-555-556',
    law: 'Criminal Code (Proclamation 414/2004)',
    article: 'Arts. 555–556',
    title: 'Bodily injury (grave and common)',
    summary: 'Intentionally injuring another person is a crime. Grave injuries are punished more heavily than common injuries.',
  },
  {
    id: 'cc-565-566',
    law: 'Criminal Code (Proclamation 414/2004)',
    article: 'Arts. 565–566',
    title: 'Female circumcision and infibulation (FGM)',
    summary: 'Circumcising a woman or girl, or infibulating her, is a crime. Infibulation is punished more heavily.',
  },
  {
    id: 'cc-648',
    law: 'Criminal Code (Proclamation 414/2004)',
    article: 'Art. 648',
    title: 'Early marriage',
    summary: 'Marrying a person below the legal age of marriage (18) is a crime, except where the law allows it.',
  },
  {
    id: 'cc-626-627',
    law: 'Criminal Code (Proclamation 414/2004)',
    article: 'Arts. 626–627',
    title: 'Sexual outrage on minors',
    summary:
      'Sexual acts with a child are crimes even if the child seems to agree. Arts. 626 (aged 13 to 18) and 627 (under 13) carry heavy punishment.',
  },
  {
    id: 'cc-597',
    law: 'Criminal Code (Proclamation 414/2004)',
    article: 'Art. 597',
    title: 'Trafficking in women and children',
    summary: 'Recruiting, moving or selling women or children by force, fraud or other means, to exploit them, is a crime.',
  },
  {
    id: 'fc-6',
    law: 'Revised Family Code (Proclamation 213/2000)',
    article: 'Art. 6',
    title: 'Consent to marriage',
    summary: 'A marriage is valid only when both spouses freely and fully agree to it. A forced marriage can be cancelled.',
  },
  {
    id: 'fc-7',
    law: 'Revised Family Code (Proclamation 213/2000)',
    article: 'Art. 7',
    title: 'Age of marriage',
    summary: 'Neither a man nor a woman may marry before 18 years of age.',
  },
];

export interface RightsTopic {
  id: string;
  title: string;
  points: string[];
  articleIds: string[];
}

export const RIGHTS_TOPICS: RightsTopic[] = [
  {
    id: 'violence',
    title: 'Violence is a crime',
    points: [
      'Hitting, injuring, rape and other sexual violence are crimes in Ethiopia — also when the person is your husband or partner.',
      'Female circumcision (FGM) and trafficking are crimes.',
      'It is not your fault. You have the right to health care, protection and justice.',
    ],
    articleIds: ['cc-564', 'cc-555-556', 'cc-620', 'cc-565-566', 'cc-597'],
  },
  {
    id: 'marriage',
    title: 'Marriage, age and consent',
    points: [
      'Women and men have equal rights in marriage.',
      'Nobody may marry before 18. A marriage needs the free and full agreement of both people.',
      'If you were forced to marry, a court can cancel the marriage.',
    ],
    articleIds: ['const-35', 'fc-6', 'fc-7', 'cc-648'],
  },
  {
    id: 'divorce',
    title: 'Divorce, property and children',
    points: [
      'Under the Revised Family Code either spouse can ask the court for a divorce. You do not need your husband’s permission.',
      'Property gained during marriage is usually shared. The court decides about children based on what is best for them.',
      'A free lawyer can explain your rights for your case before you decide.',
    ],
    articleIds: ['const-35'],
  },
  {
    id: 'police',
    title: 'Reporting to the police — your choice',
    points: [
      'You can report to the police at any time; the Women and Children units are trained for this.',
      'You do not have to report to the police to get health care, counselling or legal advice.',
      'After sexual violence, health care within 72 hours comes first — and a medical record helps if you decide to report later.',
    ],
    articleIds: [],
  },
  {
    id: 'court',
    title: 'What happens at court',
    points: [
      'If you report, the police investigate and the prosecutor decides whether to take the case to court.',
      'You may be asked to give evidence. You can ask for support, for example from a women lawyers’ association, before and during court.',
      'Cases involving children have special procedures to protect the child.',
    ],
    articleIds: ['cc-626-627'],
  },
  {
    id: 'legal-aid',
    title: 'Free legal aid',
    points: [
      'Women’s lawyers’ associations and university legal aid centres give free advice and can help with court.',
      'You can find free legal aid in Services → Legal aid, or ask a lawyer here without showing your name.',
    ],
    articleIds: [],
  },
];

export function articleById(id: string): LawArticle | undefined {
  return LAW_ARTICLES.find((a) => a.id === id);
}

/** Remove phone numbers and e-mail addresses before a question is stored or shown to a lawyer. */
export function redactContactDetails(text: string): string {
  return text
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email removed]')
    .replace(/(\+?251|0)?[\s-]?9\d(?:[\s-]?\d){7}\b/g, '[phone removed]')
    .replace(/\b\d{9,}\b/g, '[number removed]')
    .replace(/(^|[\s,.;:!?])(my name is|i am called|ስሜ|maqaan koo|maqaan kiyya|ሽመይ)\s+\S+/giu, '$1$2 [name removed]');
}
