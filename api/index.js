import express from 'express';
import { createClient } from '@supabase/supabase-js';
import cors from 'cors';

const app = express();
app.use(express.json());

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Les variables d\'environnement SUPABASE_URL et SUPABASE_ANON_KEY doivent être définies.');
}

const supabase = createClient(supabaseUrl, supabaseAnonKey);

app.use(cors());

// ➡️  MODIFIÉ : utilisez 'app.post' pour l'endpoint de recherche
app.post('/api/search', async (req, res) => {
  const { query } = req.body; // ➡️  MODIFIÉ : lisez 'query' depuis 'req.body'

  if (!query) {
    return res.status(400).json({ error: 'Le paramètre de requête "query" est requis.' });
  }

  try {
    const { data: users, error: userError } = await supabase
      .from('profils')
      .select('*')
      .or(`prenom.ilike.%${query}%,nom.ilike.%${query}%`);

    const { data: videos, error: videoError } = await supabase
      .from('videos')
      .select(`
        *,
        utilisateur_id (
          id,
          prenom,
          nom,
          photo,
          badge_verified
        )
      `)
      .ilike('description', `%${query}%`);

    if (userError || videoError) {
      console.error('Erreur Supabase:', userError || videoError);
      return res.status(500).json({ error: 'Une erreur de base de données est survenue.' });
    }

    const formattedResults = [
      ...users.map(user => ({ type: 'user', ...user })),
      ...videos.map(video => ({ type: 'video', ...video }))
    ];

    res.status(200).json(formattedResults);
  } catch (err) {
    console.error('Erreur du serveur:', err.message);
    res.status(500).json({ error: 'Erreur inattendue du serveur.' });
  }
});

// Endpoint pour l'initialisation des utilisateurs
app.get('/api/users', async (req, res) => {
    try {
        const { data: users, error } = await supabase
            .from('profils')
            .select('*');

        if (error) {
            return res.status(500).json({ error: 'Erreur de base de données.' });
        }

        const formattedUsers = users.map(user => ({ type: 'user', ...user }));
        res.status(200).json(formattedUsers);
    } catch (err) {
        res.status(500).json({ error: 'Erreur inattendue du serveur.' });
    }
});

export default app;