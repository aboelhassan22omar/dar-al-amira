/**
 * Product photos with Google Gemini (owner, 2026-12-09): one clean studio photo of a modest model in the
 * product, then the same photo once per colour, so the whole set matches.
 *
 *   node catalog/generate-photos.mjs catalog/<slug> base       # base.png from the owner's photos
 *   node catalog/generate-photos.mjs catalog/<slug> colours    # <colour>.png for every colour
 *   node catalog/generate-photos.mjs catalog/<slug> colours mauve,navy   # only these
 *
 * The API key and model come from D:\workflow\.env (GEMINI_API_KEY, GEMINI_IMAGE_MODEL) and are never
 * printed. Photos land in catalog/<slug>/generated/.
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const backend = createRequire("D:/workflow/backend/package.json");
const { GoogleGenAI } = backend("@google/genai");
backend("dotenv").config({ path: "D:/workflow/.env", quiet: true });

const folder = path.resolve(process.argv[2]);
const step = process.argv[3];
const only = process.argv[4]?.split(",");
const spec = JSON.parse(readFileSync(path.join(folder, "product.json"), "utf8"));
const out = path.join(folder, "generated");
mkdirSync(out, { recursive: true });

const key = process.env.GEMINI_API_KEY;
if (!key) throw new Error("GEMINI_API_KEY is missing in D:/workflow/.env");
const model = process.env.GEMINI_IMAGE_MODEL || "gemini-nano-banana-2.1";
const ai = new GoogleGenAI({ apiKey: key });

const part = (file) => ({
  inlineData: { mimeType: file.endsWith(".png") ? "image/png" : "image/jpeg", data: readFileSync(file).toString("base64") },
});

async function generate(prompt, images, target) {
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: [{ role: "user", parts: [...images.map(part), { text: prompt }] }],
        config: { responseModalities: ["TEXT", "IMAGE"], imageConfig: { aspectRatio: "3:4" } },
      });
      const image = response.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data && !p.thought)?.inlineData;
      if (!image) throw new Error("no image in the answer");
      writeFileSync(target, Buffer.from(image.data, "base64"));
      return true;
    } catch (error) {
      console.warn(`  attempt ${attempt} for ${path.basename(target)}: ${String(error.message ?? error).slice(0, 160)}`);
      await new Promise((resolve) => setTimeout(resolve, 4000 * attempt));
    }
  }
  return false;
}

const KHIMAR =
  "a modest French tiered khimar made of matte Gulf chiffon: three long layers cascading over each other, the longest reaching the knees, worn with a matching niqab that leaves only the eyes visible, over a plain black abaya";

if (step === "base") {
  const refs = ["1.jpeg", "3.jpeg", "2.jpeg"].map((name) => path.join(folder, "photos", name)).filter(existsSync);
  const prompt = [
    `Professional e-commerce product photograph. A modest Muslim woman wearing exactly the khimar shown in the reference photos: ${KHIMAR}.`,
    "Match the cut, the three tiers and how the chiffon falls in the references. Khimar colour: soft lead grey-blue (#6f7d99).",
    "She stands straight, facing the camera, framed from the top of the head to just below the knees, one hand lightly holding the edge of the khimar.",
    "Background: a plain, seamless warm ivory studio backdrop (#f3ece3) with soft even lighting and a gentle shadow. Photorealistic, sharp fabric texture, true-to-life colour.",
    "Absolutely no logos, no text, no watermarks, no badges, no brand marks anywhere in the image.",
  ].join(" ");
  const ok = await generate(prompt, refs, path.join(out, "base.png"));
  console.log(ok ? "base.png ready" : "base.png failed");
} else if (step === "colours") {
  const base = path.join(out, "base.png");
  if (!existsSync(base)) throw new Error("Make base.png first");
  const colours = spec.colors.filter((colour) => !only || only.includes(colour.internalName));
  let done = 0;
  // Three at a time: quicker than one by one, gentle on the API.
  for (let index = 0; index < colours.length; index += 3) {
    await Promise.all(
      colours.slice(index, index + 3).map(async (colour) => {
        const prompt = [
          `Edit this photo. Change ONLY the colour of the khimar and the niqab to ${colour.nameEn} (${colour.hex}), a solid, even, true-to-life fabric colour.`,
          "Keep everything else exactly the same: the woman, her pose, the hands, the black abaya, the folds and layers of the chiffon, the ivory background, the lighting and the framing.",
          "No logos, no text, no watermarks.",
        ].join(" ");
        const ok = await generate(prompt, [base], path.join(out, `${colour.internalName}.png`));
        done += ok ? 1 : 0;
        console.log(`${ok ? "ok  " : "FAIL"} ${colour.internalName}`);
      }),
    );
  }
  console.log(`${done}/${colours.length} colours ready`);
} else {
  console.log("Use: base | colours [names]");
}
