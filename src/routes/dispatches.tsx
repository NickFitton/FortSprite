import { createFileRoute } from "@tanstack/react-router";
import { Dispatches } from "#/components/Dispatches";
export const Route = createFileRoute("/dispatches")({ component: Dispatches });
