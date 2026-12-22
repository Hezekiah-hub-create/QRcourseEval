const vader = require('vader-sentiment');

/**
 * Sentiment, Redaction & Rule-Based Theme Summary Service (Objective 5)
 *
 * - VADER lexicon/rule-based sentiment classification (baseline for local evaluation)
 * - PII redaction (emails, Ghanaian phone numbers, index numbers) before persistence
 * - Structured rule-based theme extraction (clarity, pace, audibility, examples, engagement, connectivity)
 */

const POSITIVE_THRESHOLD = 0.05;
const NEGATIVE_THRESHOLD = -0.05;

const THEME_RULES = [
  {
    name: 'Clarity & Understanding',
    keywords: ['clear', 'clarity', 'confus', 'understand', 'explain', 'explanation', 'unclear', 'lost', 'hard to follow', 'well explained'],
  },
  {
    name: 'Teaching Pace',
    keywords: ['fast', 'slow', 'pace', 'rush', 'speed', 'too quick', 'slow down', 'move on'],
  },
  {
    name: 'Audibility & Visuals',
    keywords: ['hear', 'loud', 'mic', 'microphone', 'audio', 'sound', 'voice', 'projector', 'slide', 'board', 'visible', 'screen', 'font'],
  },
  {
    name: 'Examples & Practicals',
    keywords: ['example', 'practical', 'demo', 'code', 'lab', 'exercise', 'real world', 'hands-on', 'practice'],
  },
  {
    name: 'Engagement & Interaction',
    keywords: ['engag', 'interactiv', 'question', 'boring', 'participat', 'interesting', 'discuss', 'ask'],
  },
  {
    name: 'Online / Connectivity',
    keywords: ['internet', 'network', 'zoom', 'meet', 'teams', 'lag', 'disconnect', 'online', 'link', 'mic muted'],
  },
];

// Subtle Ghanaian student English / campus phrasing boost adjustments (kept transparent for Ch. 4 ablation)
function redactPII(text = '') {
  let out = String(text || '').trim();
  if (!out) return '';
  // Redact email addresses
  out = out.replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[REDACTED_EMAIL]');
  // Redact Ghanaian phone numbers (+233 / 02x / 05x)
  out = out.replace(/(?:\+233|0)[25]\d[\s-]?\d{3}[\s-]?\d{4}/g, '[REDACTED_PHONE]');
  // Redact HTU-style student index numbers (e.g. 0322080123 or BCSC/22/011)
  out = out.replace(/\b0\d{9}\b/g, '[REDACTED_ID]');
  out = out.replace(/\b[A-Z]{3,5}\/\d{2,4}\/\d{2,4}\b/gi, '[REDACTED_ID]');
  return out;
}

function extractThemes(text = '') {
  const lower = String(text || '').toLowerCase();
  if (!lower.trim()) return [];
  const matched = [];
  for (const rule of THEME_RULES) {
    if (rule.keywords.some((kw) => lower.includes(kw))) {
      matched.push(rule.name);
    }
  }
  return matched;
}

function analyze(text = '') {
  const redacted = redactPII(text);
  const themes = extractThemes(redacted);

  if (!redacted) {
    return { score: 0, label: 'neutral', redactedComment: '', themes: [] };
  }

  const { compound } = vader.SentimentIntensityAnalyzer.polarity_scores(redacted);
  let label = 'neutral';
  if (compound >= POSITIVE_THRESHOLD) label = 'positive';
  else if (compound <= NEGATIVE_THRESHOLD) label = 'negative';

  return {
    score: Number(compound.toFixed(4)),
    label,
    redactedComment: redacted,
    themes,
  };
}

/**
 * Produce a grounded, non-hallucinatory rule-based theme summary for a list of evaluations.
 */
function summarizeEvaluations(evaluations = []) {
  const total = evaluations.length;
  if (total === 0) {
    return {
      totalResponses: 0,
      sentimentCounts: { positive: 0, neutral: 0, negative: 0 },
      topThemes: [],
      summaryText: 'No eligible responses recorded yet.',
    };
  }

  const sentimentCounts = { positive: 0, neutral: 0, negative: 0 };
  const themeCounts = {};

  for (const ev of evaluations) {
    const lbl = ev.vader_sentiment || 'neutral';
    sentimentCounts[lbl] = (sentimentCounts[lbl] || 0) + 1;
    for (const t of ev.themes || []) {
      themeCounts[t] = (themeCounts[t] || 0) + 1;
    }
  }

  const topThemes = Object.entries(themeCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([theme, count]) => ({ theme, count }));

  const negPct = Math.round((sentimentCounts.negative / total) * 100);
  const posPct = Math.round((sentimentCounts.positive / total) * 100);
  const themePhrase =
    topThemes.length > 0
      ? ` Most frequently mentioned themes: ${topThemes.map((t) => `${t.theme} (${t.count})`).join(', ')}.`
      : '';

  const summaryText = `Based on ${total} eligible anonymous response${total === 1 ? '' : 's'}: ${posPct}% positive, ${negPct}% negative.${themePhrase}`;

  return {
    totalResponses: total,
    sentimentCounts,
    topThemes,
    summaryText,
  };
}

module.exports = { analyze, redactPII, extractThemes, summarizeEvaluations };
