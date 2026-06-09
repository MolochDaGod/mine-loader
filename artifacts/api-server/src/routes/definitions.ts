import { Router, type IRouter } from "express";
import {
  GetDefinitionsResponse,
  GetDefinitionCategoriesResponse,
  GetDefinitionsByCategoryResponse,
} from "@workspace/api-zod";
import {
  allDefinitions,
  definitionCategories,
  getDefinitionsByCategory,
} from "../data/gameDefs";

const router: IRouter = Router();

router.get("/definitions", (_req, res) => {
  const payload = GetDefinitionsResponse.parse({
    categories: definitionCategories,
    entries: allDefinitions,
  });
  res.json(payload);
});

router.get("/definitions/categories", (_req, res) => {
  const payload = GetDefinitionCategoriesResponse.parse({
    categories: definitionCategories,
  });
  res.json(payload);
});

router.get("/definitions/:category", (req, res) => {
  const categoryId = req.params.category;
  const entries = getDefinitionsByCategory(categoryId);
  const meta = definitionCategories.find((c) => c.id === categoryId);

  if (!entries || !meta) {
    res.status(404).json({ error: `Unknown category: ${categoryId}` });
    return;
  }

  const payload = GetDefinitionsByCategoryResponse.parse({
    category: meta,
    entries,
  });
  res.json(payload);
});

export default router;
