// Shared by server.ts and the app: the icon model and the pre-baked lists.
import { z } from "zod";

// Lucide (ISC) names. The app maps each one to its component in glyphs.tsx.
export const GLYPH_NAMES = [
  "Activity", "Anchor", "Aperture", "Archive", "Atom", "Award", "Banknote",
  "Bell", "Bike", "Bird", "Blocks", "Bolt", "Book", "BookOpen", "Bot", "Box",
  "Brain", "Briefcase", "Brush", "Bug", "Building", "Cake", "Calculator",
  "Calendar", "Camera", "Car", "Cat", "ChartBar", "ChartPie", "Cherry",
  "CircuitBoard", "Cloud", "Code", "Coffee", "Cog", "Compass", "Cpu",
  "CreditCard", "Crown", "Database", "Diamond", "Dog", "Feather", "FileText",
  "Film", "Fingerprint", "Fish", "Flag", "Flame", "FlaskConical", "Flower",
  "Folder", "Gamepad2", "Gem", "Ghost", "Gift", "GitBranch", "Globe",
  "GraduationCap", "Hammer", "HardDrive", "Headphones", "Heart", "Hexagon",
  "House", "Image", "Infinity", "Key", "Landmark", "Layers", "Leaf",
  "Lightbulb", "Link", "Lock", "Magnet", "Mail", "Map", "Megaphone",
  "MessageCircle", "Mic", "Monitor", "Moon", "Mountain", "Music", "Network",
  "Package", "Palette", "PawPrint", "Pen", "Plane", "Plug", "Puzzle", "Rabbit",
  "Radio", "Rocket", "Scale", "School", "Server", "Shield", "ShoppingCart",
  "Smartphone", "Snowflake", "Sparkles", "Sprout", "Star", "Store", "Sun",
  "Swords", "Tag", "Target", "Terminal", "TestTube", "Ticket", "TreePine",
  "Trophy", "Truck", "Umbrella", "User", "Users", "Wallet", "Wand", "Waves",
  "Wifi", "Wrench", "Zap",
] as const;
export type GlyphName = (typeof GLYPH_NAMES)[number];

export const EMOJIS = [
  "🚀", "⚡", "🔥", "✨", "🌟", "💎", "🎯", "🧪", "🧠", "🤖", "👾", "🐛",
  "🛠️", "🔧", "⚙️", "🧩", "📦", "🗂️", "📚", "📝", "📈", "📊", "💰", "💳",
  "🏦", "🏠", "🏢", "🏫", "🌍", "🌐", "☁️", "🌈", "☀️", "🌙", "❄️", "🌊",
  "🌲", "🌵", "🌸", "🍀", "🍎", "🍋", "🍕", "☕", "🍩", "🎂", "🎨", "🎵",
  "🎮", "🎲", "🏆", "🎁", "🔒", "🔑", "🛡️", "⚖️", "📱", "💻", "🖥️", "🗄️",
  "📡", "🔌", "🔋", "💡", "🧲", "🔭", "🧬", "⚗️", "🐶", "🐱", "🦊", "🐻",
  "🐼", "🐸", "🦉", "🐝", "🦋", "🐙", "🐳", "🦄", "🐉", "👻", "💀", "❤️",
  "🧡", "💛", "💚", "💙", "💜", "🖤", "✅", "❗",
];

export const COLORS = [
  "#ef4444", "#f97316", "#f59e0b", "#eab308", "#84cc16", "#22c55e",
  "#14b8a6", "#06b6d4", "#3b82f6", "#6366f1", "#8b5cf6", "#d946ef",
  "#ec4899", "#78716c", "#64748b", "#a1a1aa",
];

// Raw bytes before base64; keeps one stored data URL well under the 256KB kv cap.
export const MAX_IMAGE_BYTES = 150 * 1024;

export const iconSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("image"),
    src: z
      .string()
      .regex(/^data:image\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+$/)
      .max(Math.ceil((MAX_IMAGE_BYTES * 4) / 3) + 100),
  }),
  z.object({ kind: z.literal("emoji"), emoji: z.string().trim().min(1).max(32) }),
  z.object({
    kind: z.literal("glyph"),
    name: z.enum(GLYPH_NAMES),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  }),
]);
export type ProjectIcon = z.infer<typeof iconSchema>;

export const projectIconStateSchema = z.object({
  projectId: z.string(),
  name: z.string(),
  override: iconSchema.nullable(),
  discovered: iconSchema.nullable(),
  /** Repo-relative path of the discovered file, for display. */
  discoveredPath: z.string().nullable(),
});
export type ProjectIconState = z.infer<typeof projectIconStateSchema>;

export const ICONS_CHANGED = "icons-changed";
