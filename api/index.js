// Fichier: index.js
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { Pool } from 'pg';

const app = new Hono();

// Middleware CORS pour toutes les routes
app.use('*', cors());

// Initialisation du pool de connexion en dehors du gestionnaire de requêtes
// pour qu'il soit réutilisé lors des appels à chaud (hot starts).
// Cela réduit le temps de démarrage après le premier "cold start".
try {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    // Ajout d'une configuration SSL pour contourner les problèmes de connexion
    // sur Vercel. Si le problème persiste, essayez d'utiliser 'false' ou 'require'.
    // ssl: {
    //   rejectUnauthorized: false
    // }
  });
  console.log("Pool de connexion à la base de données créé.");
} catch (error) {
  console.error("Erreur fatale lors de la création du pool de connexion :", error);
}

app.post('/search', async (c) => {
  try {
    // Lecture du corps de la requête
    const requestText = await c.req.text();
    console.log("Requête reçue, corps:", requestText);
    const { query } = JSON.parse(requestText);

    if (!query || typeof query !== 'string') {
      console.error("Requête invalide: 'query' manquant ou incorrect.");
      return c.json({ error: 'La requête est invalide.' }, 400);
    }

    const searchQuery = `%${query}%`;
    console.log("Début de la recherche pour:", searchQuery);

    // Exécuter les deux requêtes en parallèle
    const [userResult, videoResult] = await Promise.all([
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

    const userResults = userResult.rows.map(user => ({
      type: 'user',
      ...user,
    }));

    const videoResults = videoResult.rows.map(video => ({
      type: 'video',
      ...video,
    }));

    const combinedResults = [...userResults, ...videoResults];
    console.log("Recherche terminée, nombre de résultats:", combinedResults.length);
    
    return c.json(combinedResults, 200);

  } catch (err) {
    console.error('Erreur du serveur lors de la recherche :', err);
    return c.json({ error: 'Erreur du serveur lors de la recherche.' }, 500);
  }
});

export default app;
