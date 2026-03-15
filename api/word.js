const VALID_CATEGORIES = ['Movies', 'Food', 'Sports', 'Geography', 'Music', 'Science'];

export default async function handler(req, res) {
    const { category } = req.query;

    if (!category || !VALID_CATEGORIES.includes(category)) {
        return res.status(400).json({ error: 'Invalid or missing category' });
    }

    try {
        const response = await fetch('https://api.openai.com/v1/chat/completions', {
            method: 'POST',
            headers: {
                'Content-Type':  'application/json',
                'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`,
            },
            body: JSON.stringify({
                model: 'gpt-4o-mini',
                messages: [
                    {
                        role: 'system',
                        content: 'You are a word game puzzle creator. Always respond with valid JSON only. No extra text.',
                    },
                    {
                        role: 'user',
                        content: `Create a WordSpy puzzle for the category: "${category}".

Rules:
- Pick ONE word related to the category
- Word must be a single word, letters only (A-Z), no spaces or hyphens
- Word length: between 4 and 11 characters
- Write a SHORT cryptic description (2 sentences max) that hints at the word WITHOUT saying it
- The description should be tricky but fair
- Do NOT include the word in the description

Return ONLY this JSON:
{"word": "YOURWORD", "description": "Your cryptic description here."}`,
                    },
                ],
                temperature: 0.92,
                max_tokens: 180,
            }),
        });

        if (!response.ok) throw new Error(`OpenAI error: ${response.status}`);

        const data    = await response.json();
        const content = data.choices[0].message.content.trim();
        const cleaned = content.replace(/```json|```/g, '').trim();
        const parsed  = JSON.parse(cleaned);

        parsed.word = parsed.word.toUpperCase().replace(/[^A-Z]/g, '');

        if (!parsed.word || parsed.word.length < 4 || parsed.word.length > 11) {
            throw new Error('Invalid word returned');
        }

        return res.status(200).json({
            word:        parsed.word,
            description: parsed.description,
        });

    } catch (err) {
        console.error('[WordSpy API]', err.message);
        return res.status(500).json({ error: 'Failed to generate word' });
    }
}
