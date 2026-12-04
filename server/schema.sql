CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(24) NOT NULL UNIQUE,
  email VARCHAR(254) NOT NULL UNIQUE,
  password_hash CHAR(60) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  role ENUM('reader', 'admin') NOT NULL DEFAULT 'reader',
  email_verified_at DATETIME(3),
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS user_profiles (
  user_id INT UNSIGNED PRIMARY KEY,
  bio VARCHAR(500) NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS user_follows (
  follower_id INT UNSIGNED NOT NULL,
  followed_id INT UNSIGNED NOT NULL,
  PRIMARY KEY (follower_id, followed_id),
  INDEX (followed_id),
  FOREIGN KEY (follower_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (followed_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS follow_notifications (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  recipient_id INT UNSIGNED NOT NULL,
  actor_id INT UNSIGNED NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  read_at TIMESTAMP(3) NULL DEFAULT NULL,
  UNIQUE KEY (recipient_id, actor_id),
  INDEX (recipient_id, id),
  INDEX (recipient_id, read_at),
  FOREIGN KEY (recipient_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS sessions (
  token_hash BINARY(32) PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  expires_at DATETIME(3) NOT NULL,
  INDEX (expires_at),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  user_id INT UNSIGNED PRIMARY KEY,
  token_hash BINARY(32) NOT NULL UNIQUE,
  requested_at DATETIME(3) NOT NULL,
  expires_at DATETIME(3) NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS account_email_codes (
  user_id INT UNSIGNED NOT NULL,
  purpose ENUM('recovery', 'password-change', 'email-verification') NOT NULL,
  code_hash BINARY(32) NOT NULL,
  salt BINARY(16) NOT NULL,
  session_hash BINARY(32),
  grant_hash BINARY(32),
  attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
  requested_at DATETIME(3) NOT NULL,
  expires_at DATETIME(3) NOT NULL,
  PRIMARY KEY (user_id, purpose),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS stories (
  id VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  title VARCHAR(180) NOT NULL,
  alternate_titles JSON,
  author VARCHAR(120) NOT NULL,
  format ENUM('manga', 'manhwa', 'manhua', 'light-novel', 'web-novel') NOT NULL,
  status ENUM('ongoing', 'completed', 'hiatus') NOT NULL,
  description TEXT,
  cover_gradient VARCHAR(240) NOT NULL,
  cover_url VARCHAR(1024),
  genres JSON NOT NULL,
  chapters INT UNSIGNED,
  rating DECIMAL(2,1),
  is_new BOOLEAN NOT NULL DEFAULT FALSE,
  is_trending BOOLEAN NOT NULL DEFAULT FALSE,
  display_order INT UNSIGNED NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS story_edition_members (
  story_id VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  group_key VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  INDEX (group_key, story_id),
  FOREIGN KEY (story_id) REFERENCES stories(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS reading_sources (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  story_id VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  provider VARCHAR(80) NOT NULL,
  url VARCHAR(1024) NOT NULL,
  UNIQUE KEY (story_id, provider),
  FOREIGN KEY (story_id) REFERENCES stories(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS reading_progress (
  user_id INT UNSIGNED NOT NULL,
  story_id VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  chapter INT UNSIGNED NOT NULL DEFAULT 0,
  confirmed_chapter INT UNSIGNED,
  completed BOOLEAN,
  shelf_override ENUM('on-hold', 'dropped'),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (user_id, story_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (story_id) REFERENCES stories(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS reading_history (
  user_id INT UNSIGNED NOT NULL,
  story_id VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  chapter INT UNSIGNED NOT NULL,
  opened_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (user_id, story_id, chapter),
  INDEX (user_id, opened_at),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (story_id) REFERENCES stories(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS reading_lists (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  name VARCHAR(80) NOT NULL,
  UNIQUE KEY (user_id, name),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS reading_list_items (
  list_id INT UNSIGNED NOT NULL,
  story_id VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  added_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (list_id, story_id),
  FOREIGN KEY (list_id) REFERENCES reading_lists(id) ON DELETE CASCADE,
  FOREIGN KEY (story_id) REFERENCES stories(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS story_reviews (
  user_id INT UNSIGNED NOT NULL,
  story_id VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  rating TINYINT UNSIGNED NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body VARCHAR(2000) NOT NULL,
  contains_spoilers BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (user_id, story_id),
  INDEX (story_id, updated_at, user_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (story_id) REFERENCES stories(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS discussion_comments (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  story_id VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  chapter INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  reply_to_id INT UNSIGNED,
  body VARCHAR(1000) NOT NULL,
  contains_spoilers BOOLEAN NOT NULL DEFAULT FALSE,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX (story_id, chapter, id),
  CONSTRAINT fk_discussion_reply FOREIGN KEY (reply_to_id) REFERENCES discussion_comments(id) ON DELETE SET NULL,
  FOREIGN KEY (story_id) REFERENCES stories(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS discussion_comment_votes (
  comment_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  PRIMARY KEY (comment_id, user_id),
  FOREIGN KEY (comment_id) REFERENCES discussion_comments(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS reader_reports (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  story_id VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  kind ENUM('comment', 'review', 'source') NOT NULL,
  target_id INT UNSIGNED NOT NULL,
  reason VARCHAR(24) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  resolved_at DATETIME(3),
  UNIQUE KEY (user_id, story_id, kind, target_id),
  INDEX (resolved_at, id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (story_id) REFERENCES stories(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
