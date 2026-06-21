const Anthropic = require('@anthropic-ai/sdk');

const client = new Anthropic(); // reads ANTHROPIC_API_KEY from env

async function generateQuestions({ description, relationshipType, nonNegotiables, dealbreakers }) {
  const profile = [
    `Core description: ${description}`,
    relationshipType ? `Relationship type sought: ${relationshipType}` : '',
    nonNegotiables ? `Non-negotiables: ${nonNegotiables}` : '',
    dealbreakers ? `Dealbreakers: ${dealbreakers}` : ''
  ].filter(Boolean).join('\n');

  const prompt = `Generate 20 scenario-based multiple choice questions for a relationship compatibility assessment.

Profile of what the creator is looking for:
${profile}

Requirements:
- Each question presents a realistic, specific scenario (no abstract "which do you prefer" questions)
- Exactly 4 options per question (A, B, C, D) representing genuinely different values or approaches — none is obviously correct
- Probe: conflict resolution, communication style, intimacy needs, social energy, priorities, lifestyle habits, emotional intelligence
- Calibrate topics to the profile above — if they listed specific dealbreakers or non-negotiables, write scenarios that surface those
- Options should feel natural, not like a personality test with transparent "good" and "bad" answers

Return ONLY valid JSON, no prose or markdown:
{
  "questions": [
    {
      "number": 1,
      "scenario": "Full scenario text.",
      "options": [
        { "label": "A", "text": "Option A text." },
        { "label": "B", "text": "Option B text." },
        { "label": "C", "text": "Option C text." },
        { "label": "D", "text": "Option D text." }
      ]
    }
  ]
}`;

  const response = await client.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 8000,
    messages: [{ role: 'user', content: prompt }]
  });

  const text = response.content[0].text;
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) throw new Error('No JSON returned from Claude for questions');

  const { questions } = JSON.parse(match[0]);
  if (!Array.isArray(questions) || questions.length === 0) throw new Error('Empty questions array');
  return questions;
}

async function generateReport({ mode, description, relationshipType, questions, aAnswers, bAnswers }) {
  const qa = questions.map(q => {
    const opts = JSON.parse(q.options);
    const aAns = aAnswers.find(a => a.question_id === q.id);
    const aOpt = opts.find(o => o.label === aAns?.selected_option);
    let line = `Q${q.number}: ${q.scenario}\n  Person A → ${aAns?.selected_option}: "${aOpt?.text}"`;
    if (bAnswers) {
      const bAns = bAnswers.find(a => a.question_id === q.id);
      const bOpt = opts.find(o => o.label === bAns?.selected_option);
      line += `\n  Person B → ${bAns?.selected_option}: "${bOpt?.text}"`;
    }
    return line;
  }).join('\n\n');

  let prompt;

  if (mode === 'solo') {
    prompt = `Generate a self-reflection compatibility report for someone who answered 20 scenario questions about relationship compatibility.

What they say they're looking for:
${description}${relationshipType ? `\nRelationship type: ${relationshipType}` : ''}

Their answers:
${qa}

Tone and framing:
- Write like a thoughtful, honest friend — not a therapist issuing a finding, not a quiz summarizing traits
- Use "your answers suggest..." or "there's a pattern of..." rather than "you are..." or "you have a tendency to..."
- watch_for items should feel like "something worth noticing and staying curious about" — not a flaw, not a diagnosis
- conversation_starter questions should feel like something the person could genuinely ask themselves or a future partner out loud — plain language, no therapy-speak
- Be honest and insightful — not flattering. Identify patterns between what they say they want and what their answers suggest they actually respond well to.

Return ONLY valid JSON:
{
  "headline": "10 words max, punchy",
  "summary": "2–3 paragraph narrative",
  "patterns": [
    { "title": "pattern name", "detail": "what this reveals, cite specific answers" }
  ],
  "watch_for": [
    { "title": "thing to watch for in a partner", "detail": "constructive and specific", "conversation_starter": "one question to ask yourself or a potential partner — plain language, not therapy-speak" }
  ],
  "closing_note": "one honest closing paragraph"
}`;
  } else {
    prompt = `Generate a relationship compatibility report comparing two people's answers to 20 scenario questions.

What Person A described they're looking for:
${description}${relationshipType ? `\nRelationship type: ${relationshipType}` : ''}

Questions and answers:
${qa}

Tone and framing:
- Write like a perceptive friend giving an honest read — not a therapist issuing a finding, not a judge delivering a verdict
- Never frame flags as verdicts about either person's character ("Person A is...", "your partner shows avoidant tendencies...")
- Frame every flag as an observation about the dynamic between two answers — what the combination reveals, not what either person is
- Red flags should feel like "worth being aware of and worth talking about" — not "here's a problem with your match"
- Green flags should reflect genuine alignment, not manufactured positivity
- conversation_starter questions should be things two people could actually say to each other — plain, natural, low-pressure

Example of the shift in tone:
INSTEAD OF: "Subject B shows avoidant tendencies under conflict, which clashes with Subject A's need for direct communication."
WRITE: "When things get tense, you two seem to reach for different things — one wants to talk it through right away, the other needs space first. Neither is wrong, but it's worth knowing going in."
conversation_starter: "What do you each actually need in the first ten minutes after a disagreement — space, or to talk it out?"

Be direct and honest. Don't soften genuine differences. Don't manufacture alignment where there isn't any. Reference specific answers when making observations. The score should reflect genuine compatibility, not optimism.

Return ONLY valid JSON:
{
  "headline": "10 words max, punchy",
  "compatibility_score": <integer 0–100>,
  "summary": "2–3 paragraph narrative",
  "green_flags": [
    { "title": "flag title", "detail": "observation about what this dynamic looks like in practice — cite specific answers", "conversation_starter": "a plain question the two could ask each other to deepen or enjoy this strength" }
  ],
  "red_flags": [
    { "title": "flag title", "detail": "observation about the dynamic between these two answers — not a verdict on either person, cite specific answers", "conversation_starter": "one plain question they could actually ask each other to start this conversation" }
  ],
  "question_breakdown": [
    {
      "number": 1,
      "scenario_excerpt": "first ~8 words of scenario",
      "a_choice": "A",
      "b_choice": "C",
      "aligned": true,
      "note": "one sentence"
    }
  ],
  "closing_note": "one honest closing paragraph"
}`;
  }

  const response = await client.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 6000,
    messages: [{ role: 'user', content: prompt }]
  });

  const text = response.content[0].text;
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) throw new Error('No JSON returned from Claude for report');
  return JSON.parse(match[0]);
}

async function generateProfile(answers) {
  const answersText = answers.map((a, i) =>
    `Scenario ${i + 1}: ${a.scenario}\nChosen: ${a.choice} — "${a.choiceText}"`
  ).join('\n\n');

  const prompt = `A person answered 10 behavioral scenario questions. Based on their specific answers, write 5–6 short, warm but honest observations — a few things worth noticing about how they tend to move through the world.

Their answers:
${answersText}

Requirements:
- Each observation is 1–3 sentences
- Grounded in a specific answer — reference what they chose and what it reveals, don't generalize
- Tone: like a perceptive, caring friend holding up a gentle mirror — not a therapist labeling, not a quiz scoring
- Use "Your answers suggest...", "There's something in how you...", "It looks like you tend to..." — NOT fixed-type labels ("You are an anxious attacher", "You're a people-pleaser", "Your attachment style is...")
- No personality typing, no diagnostic framing, no labels that stick to who someone IS — only observations about what they DO
- Neither flattering nor harsh — just clear and specific
- Focus on the 5–6 most meaningful signals, not a summary of every answer

Return ONLY valid JSON, no prose:
{
  "observations": [
    { "text": "Observation here." }
  ]
}`;

  const response = await client.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 1200,
    messages: [{ role: 'user', content: prompt }]
  });

  const text = response.content[0].text;
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) throw new Error('No JSON returned from Claude for profile');
  return JSON.parse(match[0]);
}

module.exports = { generateQuestions, generateReport, generateProfile };
