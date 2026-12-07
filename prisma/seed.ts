import { PrismaClient, MovementCategory } from "@prisma/client";

const prisma = new PrismaClient();

const movements: { name: string; category: MovementCategory }[] = [
  // Ginástica (peso corporal)
  { name: "Pull-up", category: "GYMNASTICS" },
  { name: "Strict Pull-up", category: "GYMNASTICS" },
  { name: "Kipping Pull-up", category: "GYMNASTICS" },
  { name: "Butterfly Pull-up", category: "GYMNASTICS" },
  { name: "Chest-to-bar Pull-up", category: "GYMNASTICS" },
  { name: "Bar Muscle-up", category: "GYMNASTICS" },
  { name: "Ring Muscle-up", category: "GYMNASTICS" },
  { name: "Muscle-up", category: "GYMNASTICS" },
  { name: "Ring Dip", category: "GYMNASTICS" },
  { name: "Push-up", category: "GYMNASTICS" },
  { name: "Handstand Push-up", category: "GYMNASTICS" },
  { name: "Deficit Handstand Push-up", category: "GYMNASTICS" },
  { name: "Handstand Walk", category: "GYMNASTICS" },
  { name: "Handstand Hold", category: "GYMNASTICS" },
  { name: "Wall Walk", category: "GYMNASTICS" },
  { name: "Toes-to-bar", category: "GYMNASTICS" },
  { name: "Knees-to-elbows", category: "GYMNASTICS" },
  { name: "L-Sit", category: "GYMNASTICS" },
  { name: "Hollow Rock", category: "GYMNASTICS" },
  { name: "Air Squat", category: "GYMNASTICS" },
  { name: "Pistol Squat", category: "GYMNASTICS" },
  { name: "Box Jump", category: "GYMNASTICS" },
  { name: "Box Jump Over", category: "GYMNASTICS" },
  { name: "Broad Jump", category: "GYMNASTICS" },
  { name: "Burpee", category: "GYMNASTICS" },
  { name: "Burpee Box Jump Over", category: "GYMNASTICS" },
  { name: "Bar-facing Burpee", category: "GYMNASTICS" },
  { name: "Double Under", category: "GYMNASTICS" },
  { name: "Single Under", category: "GYMNASTICS" },
  { name: "Rope Climb", category: "GYMNASTICS" },
  { name: "Legless Rope Climb", category: "GYMNASTICS" },
  { name: "GHD Sit-up", category: "GYMNASTICS" },
  { name: "Back Extension", category: "GYMNASTICS" },
  { name: "V-up", category: "GYMNASTICS" },
  { name: "Ring Row", category: "GYMNASTICS" },
  { name: "Jumping Lunge", category: "GYMNASTICS" },
  { name: "Bear Crawl", category: "GYMNASTICS" },

  // Levantamento (barra, halteres, kettlebell)
  { name: "Deadlift", category: "WEIGHTLIFTING" },
  { name: "Sumo Deadlift", category: "WEIGHTLIFTING" },
  { name: "Deficit Deadlift", category: "WEIGHTLIFTING" },
  { name: "Back Squat", category: "WEIGHTLIFTING" },
  { name: "Front Squat", category: "WEIGHTLIFTING" },
  { name: "Overhead Squat", category: "WEIGHTLIFTING" },
  { name: "Clean", category: "WEIGHTLIFTING" },
  { name: "Power Clean", category: "WEIGHTLIFTING" },
  { name: "Squat Clean", category: "WEIGHTLIFTING" },
  { name: "Hang Clean", category: "WEIGHTLIFTING" },
  { name: "Hang Power Clean", category: "WEIGHTLIFTING" },
  { name: "Clean and Jerk", category: "WEIGHTLIFTING" },
  { name: "Clean Pull", category: "WEIGHTLIFTING" },
  { name: "Split Jerk", category: "WEIGHTLIFTING" },
  { name: "Power Jerk", category: "WEIGHTLIFTING" },
  { name: "Squat Jerk", category: "WEIGHTLIFTING" },
  { name: "Snatch", category: "WEIGHTLIFTING" },
  { name: "Power Snatch", category: "WEIGHTLIFTING" },
  { name: "Squat Snatch", category: "WEIGHTLIFTING" },
  { name: "Hang Snatch", category: "WEIGHTLIFTING" },
  { name: "Hang Power Snatch", category: "WEIGHTLIFTING" },
  { name: "Snatch Pull", category: "WEIGHTLIFTING" },
  { name: "Thruster", category: "WEIGHTLIFTING" },
  { name: "Push Press", category: "WEIGHTLIFTING" },
  { name: "Push Jerk", category: "WEIGHTLIFTING" },
  { name: "Shoulder Press", category: "WEIGHTLIFTING" },
  { name: "Sumo Deadlift High Pull", category: "WEIGHTLIFTING" },
  { name: "Good Morning", category: "WEIGHTLIFTING" },
  { name: "Turkish Get-up", category: "WEIGHTLIFTING" },
  { name: "Front Rack Lunge", category: "WEIGHTLIFTING" },
  { name: "Overhead Lunge", category: "WEIGHTLIFTING" },
  { name: "Walking Lunge", category: "WEIGHTLIFTING" },
  { name: "Weighted Step-up", category: "WEIGHTLIFTING" },
  { name: "Box Step-up", category: "WEIGHTLIFTING" },
  { name: "Kettlebell Swing (Russian)", category: "WEIGHTLIFTING" },
  { name: "Kettlebell Swing (American)", category: "WEIGHTLIFTING" },
  { name: "Dumbbell Snatch", category: "WEIGHTLIFTING" },
  { name: "Dumbbell Clean", category: "WEIGHTLIFTING" },
  { name: "Dumbbell Thruster", category: "WEIGHTLIFTING" },
  { name: "Dumbbell Hang Clean", category: "WEIGHTLIFTING" },
  { name: "Devil Press", category: "WEIGHTLIFTING" },
  { name: "Man Maker", category: "WEIGHTLIFTING" },
  { name: "Wall Ball", category: "WEIGHTLIFTING" },

  // Monoestrutural (cardio)
  { name: "Row", category: "MONOSTRUCTURAL" },
  { name: "Run", category: "MONOSTRUCTURAL" },
  { name: "Bike (Air Bike)", category: "MONOSTRUCTURAL" },
  { name: "Echo Bike", category: "MONOSTRUCTURAL" },
  { name: "Ski Erg", category: "MONOSTRUCTURAL" },
  { name: "Jump Rope", category: "MONOSTRUCTURAL" },
  { name: "Shuttle Run", category: "MONOSTRUCTURAL" },

  // Outros (strongman / objetos)
  { name: "Sled Push", category: "OTHER" },
  { name: "Sled Pull", category: "OTHER" },
  { name: "Farmers Carry", category: "OTHER" },
  { name: "Yoke Carry", category: "OTHER" },
  { name: "Sandbag Carry", category: "OTHER" },
  { name: "Sandbag Clean", category: "OTHER" },
  { name: "Tire Flip", category: "OTHER" },
  { name: "Atlas Stone Lift", category: "OTHER" },
  { name: "Battle Rope", category: "OTHER" },
];

async function main() {
  // Sem @@unique([boxId, name]) no schema (a unicidade real é um índice
  // parcial criado via SQL — Prisma não gera upsert composto pra isso),
  // então checamos manualmente antes de criar.
  let created = 0;
  for (const movement of movements) {
    const existing = await prisma.movement.findFirst({
      where: { boxId: null, name: movement.name },
    });
    if (!existing) {
      await prisma.movement.create({ data: movement });
      created++;
    }
  }
  console.log(`Seed concluído: ${created} novos movimentos (total catálogo: ${movements.length}).`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
