import { Router } from "express";
export const r11 = Router();
r11.get("/v1/domain/11", (_req, res) => res.json({ ok: 11 }));
