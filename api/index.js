// Fichier: index.js
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { Pool } from 'pg';

const app = new Hono();

// Middleware CORS pour toutes les routes
app.use('*', cors());

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

app.post('/search', async (c) => {
  let responseBody;
  let responseStatus = 200;

  try {
    // Lire le corps de la requête en tant que texte et le parser
    const requestText = await c.req.text();
    const { query } = JSON.parse(requestText);

    if (!query || typeof query !== 'string') {
      responseBody = { error: 'La requête est invalide.' };
      responseStatus = 400;
      return c.json(responseBody, responseStatus);
    }

    const searchQuery = `%${query}%`;

    // Exécuter les deux requêtes en parallèle
    const [userPromise, videoPromise] = await Promise.all([
      pool.query(
        `SELECT id, prenom, nom, photo, badge_verified 
         FROM utilisateurs 
         WHERE prenom ILIKE $1 OR nom ILIKE $1`,
        [searchQuery]
      ),
      pool.query(
        `SELECT 
           v.id, 
           v.url, 
           v.description, 
           v.date_creation, 
           v.thumbnail_url as "thumbnailUrl", 
           v.width, 
           v.height,
           v.view_count as "view_count",
           v.comment_count as "comment_count",
           json_build_object(
             'id', u.id,
             'prenom', u.prenom,
             'nom', u.nom,
             'photo', u.photo,
             'badge_verified', u.badge_verified
           ) AS utilisateur_id,
           json_build_object(
             'id', ca.id,
             'prenom', ca.prenom,
             'nom', ca.nom,
             'photo', ca.photo,
             'badge_verified', ca.badge_verified
           ) AS co_author_id
         FROM videos v
         INNER JOIN utilisateurs u ON v.utilisateur_id = u.id
         LEFT JOIN utilisateurs ca ON v.co_author_id = ca.id
         WHERE v.description ILIKE $1
         ORDER BY v.date_creation DESC`,
        [searchQuery]
      ),
    ]);

    const userResults = userPromise.rows.map(user => ({
      type: 'user',
      ...user,
    }));

    const videoResults = videoPromise.rows.map(video => ({
      type: 'video',
      ...video,
    }));

    // Combinez les résultats et préparez la réponse finale
    const combinedResults = [...userResults, ...videoResults];
    responseBody = combinedResults;

  } catch (err) {
    console.error('Erreur du serveur lors de la recherche :', err);
    responseBody = { error: 'Erreur du serveur lors de la recherche.' };
    responseStatus = 500;
  }

  // C'est le SEUL point de sortie pour la réponse en cas de succès ou d'échec
  return c.json(responseBody, responseStatus);
});

export default app;
