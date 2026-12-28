const express = require('express');
const db = require('../db');
const authenticateToken = require('../middleware/auth');

const router = express.Router();

const NPC_ID_PATTERN = /^[a-zA-Z0-9_-]{1,60}$/;
const MAX_MEMORY_BYTES = 64 * 1024;
const MAX_NPCS_PER_REQUEST = 50;

/** Só aceita memórias no formato esperado e de tamanho razoável. */
function validEntries(memories) {
  if (!memories || typeof memories !== 'object' || Array.isArray(memories)) return null;
  const entries = Object.entries(memories);
  if (entries.length > MAX_NPCS_PER_REQUEST) return null;
  for (const [npcId, memory] of entries) {
    if (!NPC_ID_PATTERN.test(npcId)) return null;
    if (!memory || typeof memory !== 'object' || Array.isArray(memory)) return null;
    if (JSON.stringify(memory).length > MAX_MEMORY_BYTES) return null;
  }
  return entries;
}

// Tudo o que os personagens lembram deste jogador: { npcId: memória }
router.get('/', authenticateToken, async (req, res) => {
  try {
    const result = await db.query('SELECT npc_id, memory FROM npc_memories WHERE user_id = $1', [req.user.userId]);
    res.json(Object.fromEntries(result.rows.map(r => [r.npc_id, r.memory])));
  } catch (err) {
    console.error('Error fetching memories:', err);
    res.status(500).json({ error: 'Erro ao carregar a memória dos personagens.' });
  }
});

// Grava a memória de um ou mais personagens: { memories: { npcId: memória } }
router.put('/', authenticateToken, async (req, res) => {
  const entries = validEntries(req.body?.memories);
  if (!entries) return res.status(400).json({ error: 'Formato de memória inválido.' });
  try {
    for (const [npcId, memory] of entries) {
      await db.query(
        `INSERT INTO npc_memories (user_id, npc_id, memory, updated_at)
         VALUES ($1, $2, $3, NOW())
         ON CONFLICT (user_id, npc_id)
         DO UPDATE SET memory = $3, updated_at = NOW()`,
        [req.user.userId, npcId, JSON.stringify(memory)]
      );
    }
    res.json({ saved: entries.length });
  } catch (err) {
    console.error('Error saving memories:', err);
    res.status(500).json({ error: 'Erro ao guardar a memória dos personagens.' });
  }
});

router.delete('/', authenticateToken, async (req, res) => {
  try {
    await db.query('DELETE FROM npc_memories WHERE user_id = $1', [req.user.userId]);
    res.json({ message: 'Memória apagada.' });
  } catch (err) {
    console.error('Error deleting memories:', err);
    res.status(500).json({ error: 'Erro ao apagar a memória dos personagens.' });
  }
});

module.exports = router;
module.exports.validEntries = validEntries;
