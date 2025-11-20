import express from "express";
import multer from "multer";
import fs from "fs";
import mammoth from "mammoth";
import { pdf } from "pdf-parse";
import User from "../models/User.js";
import { protect } from "../middleware/authMiddleware.js";

import OpenAI from "openai";

const router = express.Router();
const upload = multer({ dest: "uploads/" });

// Upload resume and extract skills

router.post("/upload", protect, upload.single("resume"), async (req, res) => {
  try {
    const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    const userId = req.user.id;
    const filePath = req.file.path;
    const fileType = req.file.mimetype;

    let text = "";

    if (fileType === "application/pdf") {
      const dataBuffer = fs.readFileSync(filePath);
      const result = await pdf(dataBuffer);
      text = result.text;
    } else if (
      fileType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
      fileType === "application/msword"
    ) {
      const result = await mammoth.extractRawText({ path: filePath });
      text = result.value;
    } else {
      return res.status(400).json({ error: "Unsupported file format" });
    }

    fs.unlinkSync(filePath); // remove uploaded file

    if (!text.trim()) return res.status(400).json({ error: "No text found in resume" });

    // Extract skills using OpenAI embeddings
  const skills = await extractSkillsNLP(text, openai);

    // Save skills to user
    await User.findByIdAndUpdate(userId, { skills, resumeFile: req.file.originalname });

    res.json({ message: "Resume parsed and saved successfully", skills, wordCount: text.split(/\s+/).length });

  } catch (err) {
    console.error("Resume parsing error:", err.message);
    res.status(500).json({ error: "Failed to parse resume", details: err.message });
  }
});

// NLP-based skill extraction
async function extractSkillsNLP(text, openai) {
  const knownSkills = [
    "JavaScript","Python","React","Node.js","HTML","CSS",
    "MongoDB","Express","SQL","Java","C++","AI","Machine Learning"
  ];

  const response = await openai.embeddings.create({
    model: "text-embedding-3-large",
    input: [text, ...knownSkills]
  });

  const textEmbedding = response.data[0].embedding;
  const skillEmbeddings = response.data.slice(1).map(d => d.embedding);

  const matchedSkills = knownSkills.filter((skill, idx) => cosineSimilarity(textEmbedding, skillEmbeddings[idx]) > 0.7);
  return matchedSkills;
}

// Cosine similarity
function cosineSimilarity(vecA, vecB) {
  let dot = 0.0, normA = 0.0, normB = 0.0;
  for (let i = 0; i < vecA.length; i++) {
    dot += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export default router;
