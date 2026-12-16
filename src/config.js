export function readConfig(env = process.env) {
  const token = env.DISCORD_TOKEN?.trim();
  const guildId = env.DISCORD_GUILD_ID?.trim() || undefined;

  if (!token) {
    throw new Error('DISCORD_TOKEN is required.');
  }
  if (guildId && !/^\d{17,20}$/.test(guildId)) {
    throw new Error('DISCORD_GUILD_ID must be a Discord server ID.');
  }

  return { token, guildId };
}
