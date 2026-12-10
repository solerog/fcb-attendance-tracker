CREATE OR REPLACE VIEW attendance_details WITH (security_invoker=true) AS
 SELECT a.match_id,
    a.seat_id,
    a.person_id,
    p.name,
    p.first_surname,
    p.second_surname,
    p.description,
    s.owner_id,
    m.season_id,
    m.date,
    m.status,
    home.name AS home_team_name,
    away.name AS away_team_name,
    c.name AS competition_name,
    a.acces,
    a.boca,
    a.fila,
    a.seient
   FROM attendance a
     JOIN people p ON p.id = a.person_id
     JOIN seats s ON s.id = a.seat_id
     JOIN matches m ON m.id = a.match_id
     JOIN teams home ON home.id = m.home_team_id
     JOIN teams away ON away.id = m.away_team_id
     JOIN competitions c ON c.code = m.competition_code;;

REVOKE ALL ON attendance_details FROM anon;
GRANT SELECT ON attendance_details TO authenticated;

-- ---------------------------------------------------------

CREATE OR REPLACE VIEW attendance_stats WITH (security_invoker=true) AS
 SELECT a.person_id,
    p.name,
    p.first_surname,
    p.second_surname,
    p.description,
    m.season_id,
    count(*) AS matches_attended
   FROM attendance a
     JOIN people p ON p.id = a.person_id
     JOIN matches m ON m.id = a.match_id
     JOIN settings s ON s.season_id = m.season_id AND s.home_team_id = m.home_team_id
  WHERE a.person_id IS NOT NULL AND m.date > '2025-11-01 00:00:00+00'::timestamp with time zone
  GROUP BY a.person_id, p.name, p.first_surname, p.second_surname, p.description, m.season_id;;

REVOKE ALL ON attendance_stats FROM anon;
GRANT SELECT ON attendance_stats TO authenticated;

-- ---------------------------------------------------------

CREATE OR REPLACE VIEW match_details WITH (security_invoker=true) AS
 SELECT m.id,
    m.season_id,
    m.home_team_id,
    m.away_team_id,
    m.date,
    m.status,
    m.matchday,
    m.tickets_open,
    m.tickets_requested,
    m.request_deadline,
    c.code AS competition_code,
    c.name AS competition_name,
    c.shortname AS competition_shortname,
    c.emblem AS competition_emblem,
    home.name AS home_team_name,
    home.shortname AS home_team_shortname,
    home.tla AS home_team_tla,
    home.crest AS home_team_crest,
    away.name AS away_team_name,
    away.shortname AS away_team_shortname,
    away.tla AS away_team_tla,
    away.crest AS away_team_crest
   FROM matches m
     JOIN competitions c ON c.code = m.competition_code
     JOIN teams home ON home.id = m.home_team_id
     JOIN teams away ON away.id = m.away_team_id;;

REVOKE ALL ON match_details FROM anon;
GRANT SELECT ON match_details TO authenticated;

-- ---------------------------------------------------------

CREATE OR REPLACE VIEW match_ticket_stats AS
 SELECT s.name AS season_name,
    m.season_id,
    count(m.id) AS available_matches,
    count(m.id) FILTER (WHERE m.tickets_requested = true) AS requested_matches,
    count(m.id) FILTER (WHERE m.tickets_requested = false OR m.tickets_requested IS NULL) AS not_requested_matches,
    round(count(m.id) FILTER (WHERE m.tickets_requested = true)::numeric / NULLIF(count(m.id), 0)::numeric * 100::numeric, 1) AS requested_percentage,
    count(m.id) FILTER (WHERE (EXISTS ( SELECT 1
           FROM attendance a
          WHERE a.match_id = m.id AND a.person_id IS NOT NULL))) AS attended_matches,
    round(count(m.id) FILTER (WHERE (EXISTS ( SELECT 1
           FROM attendance a
          WHERE a.match_id = m.id AND a.person_id IS NOT NULL)))::numeric / NULLIF(count(m.id), 0)::numeric * 100::numeric, 1) AS attended_percentage
   FROM matches m
     JOIN seasons s ON s.id = m.season_id
  WHERE m.home_team_id = 81 AND m.date > '2025-11-01 00:00:00+00'::timestamp with time zone AND (m.date < now() OR m.tickets_open OR m.tickets_requested)
  GROUP BY m.season_id, s.name
  ORDER BY m.season_id DESC;;

REVOKE ALL ON match_ticket_stats FROM anon;
GRANT SELECT ON match_ticket_stats TO authenticated;

-- ---------------------------------------------------------

CREATE OR REPLACE VIEW seat_details WITH (security_invoker=true) AS
 SELECT s.id,
    s.owner_id,
    p.name AS owner_name,
    p.clau_soci
   FROM seats s
     JOIN people p ON p.id = s.owner_id;;

REVOKE ALL ON seat_details FROM anon;
GRANT SELECT ON seat_details TO authenticated;
