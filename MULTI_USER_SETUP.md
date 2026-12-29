# Espaces de planning indépendants

## Fonctionnement prévu

Le même site et le même Cloudflare Worker servent deux personnes, avec deux clés différentes :

- `API_TOKEN` : espace `principal`, utilisé par le propriétaire actuel du planning.
- `COLLEAGUE_API_TOKEN` : espace `collegue`, réservé à la collègue.

Le Worker choisit l'espace à partir de la clé présentée. Le navigateur ne peut pas envoyer ni modifier `owner_id`. Toutes les lectures et écritures sont filtrées côté serveur par cet espace.

Le roulement théorique de neuf jours reste calculé dans le navigateur à partir du 1er janvier 2026. Une base collègue vide affiche donc le même roulement sans recopier les congés ou modifications personnelles du propriétaire. Seules ses propres modifications sont enregistrées dans son espace Neon.

Le cache local du navigateur est lui aussi séparé par clé de synchronisation : changer de compte sur un même appareil ne doit pas transférer les modifications locales d'une personne vers l'autre.

## Base Neon — état vérifié le 29 décembre 2026

La base utilisée par le Worker est le projet Neon `mon-planning`, base `planning`.

La migration additive a été appliquée à la branche principale après un essai sur une branche temporaire :
- table créée : `planning_days_by_user` ;
- clé primaire : `(owner_id, day_date)` ;
- les 18 lignes de `planning_days` ont été copiées dans `owner_id = 'principal'` ;
- vérification après application : 18 lignes principal, 0 ligne collègue ;
- la table historique `planning_days` n'a pas été supprimée ni modifiée.

La migration est conservée dans `migrations/001-planning-days-by-user.sql` à titre de trace. Elle n'a pas besoin d'être relancée sur cette base.

## Configuration Cloudflare encore nécessaire

Le Worker `mon-planning-api` doit être déployé avec le code de `src/index.js` sur la branche de développement, après vérification finale.

Secrets à conserver côté Cloudflare :
- `DATABASE_URL`
- `API_TOKEN` — clé actuelle, à conserver inchangée.

Secret à ajouter côté Cloudflare :
- `COLLEAGUE_API_TOKEN` — clé forte et aléatoire, propre à la collègue.

Aucun secret ne doit être ajouté au dépôt Git, au HTML ou à une application mobile. Le connecteur Cloudflare n'est pas disponible dans cette session : le secret et le déploiement ne peuvent donc pas être exécutés depuis ChatGPT ici.

## Contrôles réalisés sur le code

- Les scripts JavaScript de la page passent l'analyse syntaxique.
- Le Worker passe l'analyse syntaxique.
- Test simulé : clé inconnue refusée (401).
- Test simulé : la clé principale sélectionne uniquement `principal`.
- Test simulé : la clé collègue sélectionne uniquement `collegue`.
- Les dates calendaires impossibles sont rejetées (400).
- L'accès navigateur est limité à l'origine GitHub Pages publiée.

Ces contrôles sont des tests locaux simulés. Ils ne remplacent pas un test réel après déploiement contre le Worker Cloudflare.

## Dernières étapes avant utilisation

1. Ajouter `COLLEAGUE_API_TOKEN` dans les secrets du Worker Cloudflare.
2. Déployer le Worker de cette branche en conservant `API_TOKEN` et `DATABASE_URL`.
3. Tester les deux clés séparément : chacune doit lire et modifier uniquement son propre espace.
4. Publier la version de `index.html` de cette branche sur GitHub Pages.
5. Sur l'appareil de la collègue, saisir l'URL du Worker et sa clé personnelle. Elle retrouvera son roulement théorique et ses propres modifications sur ses appareils.

Ne pas fusionner automatiquement cette branche dans `main` avant validation des tests réels.