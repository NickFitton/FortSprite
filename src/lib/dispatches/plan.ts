// Casiell89's Mission Data sheet, base rewards and minimum party sizes.
// https://www.reddit.com/r/CrimsonDesert/comments/1ssk3ur/dispatch_mission_database_and_management_sheet/
import catalog from "./catalog.json";
export { catalog };
export type Mission = (typeof catalog)[number];
export const resources = ["Weapons", "Stone", "Wood", "Food", "Funds"];
const food = 3,
  funds = 4;
const zero = () => resources.map(() => 0);

// Prefer high throughput. Keep food runs affordable after a single escort.
const suppliers = resources.map((_, i) =>
  catalog
    .filter((m) => m.reward[i] > 0 && (i !== food || m.cost[funds] <= 5100))
    .sort((a, b) => b.reward[i] / b.hours - a.reward[i] / a.hours),
);

export function plan(goals: Mission[], initial: number[]) {
  const stock = [...initial],
    gained = zero();
  const steps: { mission: Mission; intended: boolean; hour: number }[] = [];
  let hour = 0;
  const snapshot = () => ({ hour, stock: [...stock], gained: [...gained] });
  const points = [snapshot()];
  function run(mission: Mission, intended: boolean) {
    steps.push({ mission, intended, hour });
    mission.cost.forEach((n, i) => {
      stock[i] -= n;
    });
    points.push(snapshot());
    hour += mission.hours;
    mission.reward.forEach((n, i) => {
      stock[i] += n;
      gained[i] += n;
    });
    points.push(snapshot());
  }
  for (const goal of goals) {
    // Weapons need stone. Gathering needs food and funds. Recheck after
    // each run because the last two resources pay for each other.
    while (true) {
      let next = goal;
      const visited = new Set<Mission>();
      while (true) {
        const missing = next.cost.findIndex((n, i) => n > stock[i]);
        if (missing < 0) break;
        const choices = suppliers[missing];
        const affordable = choices.find((m) =>
          m.cost.every((n, i) => n <= stock[i]),
        );
        if (affordable) {
          next = affordable;
          break;
        }
        next = choices[0];
        if (!next || visited.has(next))
          return { steps, points, hour, blocked: true };
        visited.add(next);
      }
      run(next, next === goal);
      if (next === goal) break;
    }
  }
  return { steps, points, hour, blocked: false };
}
