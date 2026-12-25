import { Router } from "express";
import { getGeoForCourse } from "../lib/courseHoles.js";
import { getCourse } from "../rooms/courses.js";

export const courseHolesRouter = Router();

/** Green positions for a course already in play. Public, like /api/weather —
 * it's map data about a golf course, nothing about any player. A player's own
 * GPS position never comes here; distances are worked out on their phone. */
courseHolesRouter.get("/", async (req, res) => {
  const courseId = typeof req.query.courseId === "string" ? req.query.courseId : "";
  const course = getCourse(courseId);
  if (!course) return res.json({ holes: null });
  try {
    const holes = await getGeoForCourse(course);
    res.json({ holes });
  } catch {
    res.json({ holes: null });
  }
});
