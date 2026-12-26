import { scoped, id } from "./core.js";
export const Task = scoped("Task", {
  title: String,
  description: String,
  status: String,
  priority: String,
  assignee: id,
  due: Date,
  labels: String,
  subtasks: String,
  file: id,
  message: id,
  comments: [{ author: String, text: String, at: Date }],
  history: [String],
  reminded: Boolean,
});
