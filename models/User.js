import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
  name: String,
  email: { type: String, unique: true },
  password: String,
  role: String,
  skills: [String],      // Stores parsed skills
  resumeFile: String,    // Stores uploaded resume file name (optional)
});

export default mongoose.model("User", userSchema);
