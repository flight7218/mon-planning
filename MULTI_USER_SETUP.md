# Espaces de planning indépendants

Cette branche prépare deux espaces de données derrière le même Cloudflare Worker.

## Sécurité et fonctionnement

- Le secret existant `API_TOKEN` reste associé à l'espace `principal`.
- Un nouveau secret Cloudflare `COLLEAGUE_API_TOKEN` sera associé à l'espace `collegue`.
- Le navigateur n'envoie qu'un jeton dans l'en-tête Authorization. Il ne reçoit jamais les secrets du serveur.
- Le Worker déduit l'espace depuis le jeton et applique systématiquement ce filtre aux lectures et écritures.
- Le client ne peut pas choisir lui-même `owner_id`; cette valeur est déterminée côté serveur.
- La table d'origine `planning_days` n'est pas supprimée ni modifiée.

## Migration de base de données

Avant de déployer le Worker de cette branche, exécuter une fois `migrations/001-planning-days-by-user.sql` sur la base Neon actuellement utilisée.

Cette migration crée `planning_days_by_user` et copie les données existantes dans l'espace `principal`. Elle est additive et réexécutable.

## Secrets Cloudflare

Conserver les secrets déjà configurés :
- `DATABASE_URL`
- `API_TOKEN` (clé actuelle, inchangée)

Ajouter :
- `COLLEAGUE_API_TOKEN` (nouvelle clé aléatoire forte, générée et conservée côté Cloudflare)

Ne jamais inscrire ces valeurs dans Git, dans le HTML ou dans un APK.

## Déploiement

Ne pas déployer cette branche avant :
1. d'avoir sauvegardé la base Neon ;
2. d'avoir exécuté et vérifié la migration ;
3. d'avoir ajouté le nouveau secret ;
4. d'avoir testé les deux clés : chacune doit lire uniquement ses propres lignes.

Le déploiement de cette branche mettra à jour le Worker configuré dans `wrangler.jsonc`. Le site GitHub Pages n'est pas modifié par ces changements tant que `index.html` n'est pas fusionné/déployé.
