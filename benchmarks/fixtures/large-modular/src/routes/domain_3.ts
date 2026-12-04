import { Router } from "express";
export const r3 = Router();
r3.get("/v1/domain/3", (_req, res) => res.json({ ok: 3 }));
