import { loadEnvFile } from 'node:process';
import { Client, Events, GatewayIntentBits } from 'discord.js';
import { readConfig } from './config.js';
import { createApi } from './api.js';
import { createService } from './service.js';
import { createRenderer } from './render.js';
import { openPreferences } from './preferences.js';
import { createHandler, registerCommands } from './discord/index.js';

async function main() {
  try {
    loadEnvFile();
  } catch (error) {
    if (error.code !== 'ENOENT') {
      console.error('Could not read the .env file.');
      process.exitCode = 1;
      return;
    }
  }

  let config;
  try {
    config = readConfig();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
    return;
  }

  let preferences;
  try {
    preferences = openPreferences();
  } catch {
    console.error('Could not open the player preferences database.');
    process.exitCode = 1;
    return;
  }

  const client = new Client({
    intents: [GatewayIntentBits.Guilds],
    allowedMentions: { parse: [] },
  });
  const renderer = createRenderer();
  const handleInteraction = createHandler({
    service: createService(createApi()),
    render: renderer.render,
    preferences,
  });
  const interactions = new Set();
  let stopping = false;

  async function stop(exitCode = 0) {
    if (stopping) {
      return;
    }
    stopping = true;
    process.exitCode = exitCode;
    const [discord] = await Promise.allSettled([
      Promise.resolve().then(() => client.destroy()),
      ...interactions,
    ]);
    const resources = await Promise.allSettled([
      Promise.resolve().then(() => renderer.close()),
      Promise.resolve().then(() => preferences.close()),
    ]);
    if ([discord, ...resources].some((result) => result.status === 'rejected')) {
      console.error('Could not close all bot resources.');
      process.exitCode = 1;
    }
  }

  process.once('SIGINT', () => void stop());
  process.once('SIGTERM', () => void stop());

  client.once(Events.ClientReady, async (readyClient) => {
    try {
      await registerCommands(readyClient, config.guildId);
      console.log('Eternal Gores bot is ready.');
    } catch {
      console.error('Could not register commands with Discord.');
      await stop(1);
    }
  });

  client.on(Events.InteractionCreate, (interaction) => {
    if (stopping) return;
    const pending = handleInteraction(interaction).catch(() => {
      console.error('Could not process Discord interaction.');
    });
    interactions.add(pending);
    void pending.then(() => interactions.delete(pending));
  });

  client.on(Events.Error, () => {
    console.error('The Discord connection encountered an error.');
  });

  try {
    await client.login(config.token);
  } catch {
    if (!stopping) {
      console.error('Could not log in to Discord.');
      await stop(1);
    }
  }
}

await main();
