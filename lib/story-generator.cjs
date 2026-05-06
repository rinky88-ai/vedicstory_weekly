const { OPENAI_API_KEY, OPENAI_MODEL, OPENAI_IMAGE_MODEL } = require("./env.cjs");

function extractTextFromResponse(data) {
  if (typeof data.output_text === "string" && data.output_text.trim()) {
    return data.output_text.trim();
  }

  const texts = [];
  for (const item of data.output || []) {
    for (const content of item.content || []) {
      if (content.type === "output_text" && content.text) {
        texts.push(content.text);
      }
    }
  }

  return texts.join("\n").trim();
}

function countWords(text) {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function isAcceptableWordCount(wordCount) {
  return wordCount >= 1700 && wordCount <= 2300;
}

async function expandStoryText(story, draftText) {
  let candidate = draftText;

  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const prompt = [
      `Expand the following Sanatan Dharma story titled "${story.storyTitle}" without changing its key events.`,
      "Current draft:",
      candidate,
      "Requirements:",
      "- Keep the story accurate, child-friendly, warm, and easy to read aloud.",
      "- Add more scene-setting, dialogue, emotional detail, and transitions.",
      "- Keep the same ending and lesson.",
      "- Return only the revised story body.",
      "- The revised story should be about 2000 words and must land between 1700 and 2300 words.",
    ].join("\n\n");

    const data = await callOpenAi({
      model: OPENAI_MODEL,
      input: prompt,
      max_output_tokens: 9000,
    });

    candidate = extractTextFromResponse(data);
    const storyWordCount = countWords(candidate);
    console.log(`Expansion attempt ${attempt} for "${story.storyTitle}" returned ${storyWordCount} words.`);

    if (isAcceptableWordCount(storyWordCount)) {
      return candidate;
    }
  }

  return draftText;
}

async function compressStoryText(story, draftText) {
  let candidate = draftText;

  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const prompt = [
      `Tighten the following Sanatan Dharma story titled "${story.storyTitle}" without removing important events.`,
      "Current draft:",
      candidate,
      "Requirements:",
      "- Keep the story accurate, child-friendly, warm, and easy to read aloud.",
      "- Preserve the same beginning, turning points, and ending.",
      "- Trim repetitive details and keep the pacing lively.",
      "- Return only the revised story body.",
      "- The revised story should be about 2000 words and must land between 1700 and 2300 words.",
    ].join("\n\n");

    const data = await callOpenAi({
      model: OPENAI_MODEL,
      input: prompt,
      max_output_tokens: 9000,
    });

    candidate = extractTextFromResponse(data);
    const storyWordCount = countWords(candidate);
    console.log(`Compression attempt ${attempt} for "${story.storyTitle}" returned ${storyWordCount} words.`);

    if (isAcceptableWordCount(storyWordCount)) {
      return candidate;
    }
  }

  return draftText;
}

async function callOpenAi(payload) {
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${OPENAI_API_KEY}`,
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`OpenAI story generation failed: ${response.status} ${errorText}`);
  }

  return response.json();
}

async function generateStoryText(story) {
  if (!OPENAI_API_KEY) {
    throw new Error("OPENAI_API_KEY is missing. Add it to .env to generate stories.");
  }

  const sceneSchema = {
    name: "weekly_story_scenes",
    strict: true,
    schema: {
      type: "object",
      additionalProperties: false,
      properties: {
        scenes: {
          type: "array",
          minItems: 8,
          maxItems: 8,
          items: {
            type: "object",
            additionalProperties: false,
            properties: {
              heading: { type: "string" },
              text: { type: "string" },
            },
            required: ["heading", "text"],
          },
        },
      },
      required: ["scenes"],
    },
  };

  let feedback = "";

  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const prompt = [
      `Create a child-friendly Sanatan Dharma story package for "${story.storyTitle}".`,
      `Publish date: ${story.publishDate}.`,
      `Short description: ${story.shortDescription}.`,
      `Source tradition: ${story.source}.`,
      `Core value: ${story.defaultMoral}.`,
      "Requirements:",
      "- Return exactly 8 story scenes as JSON.",
      "- Each scene text should be about 230 to 280 words.",
      "- Across all 8 scenes, the total story should be between 1800 and 2200 words.",
      "- The story should read smoothly in chronological order when the 8 scene texts are joined together.",
      "- Keep the writing warm, accurate, respectful, vivid, and easy to read aloud.",
      "- Avoid preaching in the story body; save takeaways for the morals.",
      feedback,
    ]
      .filter(Boolean)
      .join("\n");

    const data = await callOpenAi({
      model: OPENAI_MODEL,
      input: prompt,
      max_output_tokens: 9000,
      text: {
        format: {
          type: "json_schema",
          ...sceneSchema,
        },
      },
    });

    const storyPayload = JSON.parse(extractTextFromResponse(data));
    const storyText = storyPayload.scenes
      .map((scene) => scene.text.trim())
      .filter(Boolean)
      .join("\n\n");
    const storyWordCount = countWords(storyText);
    console.log(`Story attempt ${attempt} for "${story.storyTitle}" returned ${storyWordCount} words.`);

    if (isAcceptableWordCount(storyWordCount)) {
      return storyText;
    }

    if (storyWordCount >= 1400) {
      const adjustedStory =
        storyWordCount < 1700 ? await expandStoryText(story, storyText) : await compressStoryText(story, storyText);
      const adjustedWordCount = countWords(adjustedStory);
      if (isAcceptableWordCount(adjustedWordCount)) {
        return adjustedStory;
      }
    }

    feedback = `The previous draft was ${storyWordCount} words long. Regenerate all 8 scenes so the combined story is about 2000 words and lands between 1700 and 2300 words.`;
  }

  throw new Error(`OpenAI story generation for "${story.storyTitle}" did not meet the target length after 3 attempts.`);
}

async function generateStoryPackage(story) {
  const storyText = await generateStoryText(story);

  const schema = {
    name: "weekly_story_package",
    strict: true,
    schema: {
      type: "object",
      additionalProperties: false,
      properties: {
        moral_5_7: { type: "string" },
        moral_8_10: { type: "string" },
        moral_11_14: { type: "string" },
        illustration_prompt: { type: "string" },
      },
      required: ["moral_5_7", "moral_8_10", "moral_11_14", "illustration_prompt"],
    },
  };

  const prompt = [
    `Based on the following Sanatan Dharma story titled "${story.storyTitle}", create three age-appropriate morals and one illustration prompt.`,
    "Story:",
    storyText,
    "Requirements:",
    "- Return three different moral sections, each 70 to 120 words, tailored for ages 5-7, 8-10, and 11-14.",
    "- The age-wise morals should feel developmentally appropriate and use age-matched vocabulary.",
    "- Also return a single detailed illustration prompt for a bright, kid-friendly, culturally respectful scene from the story.",
    "- Output only the requested JSON fields.",
  ].join("\n\n");

  const data = await callOpenAi({
    model: OPENAI_MODEL,
    input: prompt,
    max_output_tokens: 3000,
    text: {
      format: {
        type: "json_schema",
        ...schema,
      },
    },
  });

  const content = extractTextFromResponse(data);
  const parsed = JSON.parse(content);
  return {
    story: storyText,
    ...parsed,
  };
}

async function generateIllustrationDataUrl(prompt) {
  if (!OPENAI_API_KEY) {
    throw new Error("OPENAI_API_KEY is missing. Add it to .env to generate illustrations.");
  }

  const response = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: OPENAI_IMAGE_MODEL,
      prompt: [
        "Create a single bright, child-friendly illustration for a Vedic story page.",
        "Use a warm storybook style with expressive characters, clean composition, and culturally respectful details.",
        "Do not include any text, captions, letters, watermarks, borders, or UI elements in the image.",
        prompt,
      ].join("\n"),
      size: "1536x1024",
      quality: "medium",
      output_format: "jpeg",
      output_compression: 80,
      background: "opaque",
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`OpenAI image generation failed: ${response.status} ${errorText}`);
  }

  const data = await response.json();
  const base64 = data.data?.[0]?.b64_json;
  if (!base64) {
    throw new Error("OpenAI image generation did not return base64 image data.");
  }

  return `data:image/jpeg;base64,${base64}`;
}

function createFallbackIllustrationDataUrl(storyTitle) {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 675">
      <defs>
        <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#9ddcff" />
          <stop offset="50%" stop-color="#ffe39b" />
          <stop offset="100%" stop-color="#ffc1b5" />
        </linearGradient>
      </defs>
      <rect width="1200" height="675" fill="url(#bg)" rx="36" />
      <circle cx="186" cy="138" r="76" fill="#fff4c0" opacity="0.9" />
      <circle cx="1030" cy="122" r="56" fill="#ffffff" opacity="0.6" />
      <path d="M120 548c76-84 179-138 284-138 114 0 170 76 281 76 93 0 154-55 236-55 79 0 132 30 159 48v196H120z" fill="#b6e3a1" />
      <path d="M0 592c110-47 200-68 270-68 115 0 169 59 276 59 103 0 184-53 270-53 135 0 263 62 384 145H0z" fill="#6cc38a" />
      <rect x="96" y="92" width="1008" height="492" rx="32" fill="rgba(255,255,255,0.72)" />
      <text x="600" y="250" text-anchor="middle" font-family="'Comic Sans MS', 'Trebuchet MS', sans-serif" font-size="34" font-weight="700" fill="#1d2a44">
        Illustration Placeholder
      </text>
      <text x="600" y="318" text-anchor="middle" font-family="'Comic Sans MS', 'Trebuchet MS', sans-serif" font-size="52" font-weight="700" fill="#1d2a44">
        ${escapeXml(storyTitle)}
      </text>
      <text x="600" y="392" text-anchor="middle" font-family="'Comic Sans MS', 'Trebuchet MS', sans-serif" font-size="26" fill="#3c4d6b">
        Update OPENAI_API_KEY in .env to replace this with a generated scene.
      </text>
    </svg>
  `.trim();

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function escapeXml(value) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

module.exports = {
  createFallbackIllustrationDataUrl,
  generateStoryPackage,
  generateIllustrationDataUrl,
};
