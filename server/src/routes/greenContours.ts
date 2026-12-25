import { Router } from "express";
import { getGreenContours, getSurveyedHoles, golfkitConfigured } from "../lib/golfkit.js";
import { getCourse } from "../rooms/courses.js";

export const greenContoursRouter = Router();

/** Which holes of a course have a contour survey. `holes: null` means we
 * couldn't tell (or GolfKit isn't set up): the app then offers none, since
 * there'd be nothing behind the link. */
greenContoursRouter.get("/available", async (req, res) => {
  const course = getCourse(typeof req.query.courseId === "string" ? req.query.courseId : "");
  if (!course || !golfkitConfigured()) return res.json({ holes: null });
  try {
    res.json({ holes: await getSurveyedHoles(course) });
  } catch {
    res.json({ holes: null });
  }
});

/** The contour map of one hole's green. Public, like /api/course-holes: it's
 * data about a golf course, nothing about any player. */
greenContoursRouter.get("/", async (req, res) => {
  const course = getCourse(typeof req.query.courseId === "string" ? req.query.courseId : "");
  const hole = Number(req.query.hole);
  if (!course || !golfkitConfigured()) return res.json({ contours: null });
  try {
    res.json({ contours: await getGreenContours(course, hole) });
  } catch {
    res.json({ contours: null });
  }
});
