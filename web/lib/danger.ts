// Words that mean she may be in danger right now (en / am / om / ti). Used on the client
// to show emergency help immediately, and on the server to put safety first in the reply.
const DANGER = [
  // English
  'kill me', 'going to kill', 'will kill', 'knife', 'gun', 'weapon', 'not safe', 'in danger', 'locked me',
  'he is here', 'he is coming', 'strangl', 'choking', 'suicide', 'kill myself', 'end my life', 'help me now',
  // Amharic
  'ሊገድለኝ', 'ይገድለኛል', 'እገድልሻለሁ', 'ቢላዋ', 'ሽጉጥ', 'ደህንነት አይሰማኝም', 'አደጋ ላይ', 'ቆልፎብኝ', 'ራሴን ማጥፋት', 'ራሴን ልገድል', 'አሁን እርዱኝ',
  // Afaan Oromo
  'na ajjeesa', 'ajjeesuu', 'billaa', 'qawwee', 'nageenya hin qabu', 'balaa keessa', 'of ajjeesuu',
  // Tigrinya
  'ክቐትለኒ', 'ቢላዕ', 'ሽጉጥ', 'ውሕስነት የብለይን', 'ሓደጋ',
];

const SELF_HARM = ['suicide', 'kill myself', 'end my life', 'ራሴን ማጥፋት', 'ራሴን ልገድል', 'of ajjeesuu'];

export function detectDanger(text: string): { danger: boolean; selfHarm: boolean } {
  const s = text.toLowerCase();
  return {
    danger: DANGER.some((w) => s.includes(w)),
    selfHarm: SELF_HARM.some((w) => s.includes(w)),
  };
}
