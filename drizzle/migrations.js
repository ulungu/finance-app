// Bump this line when a .sql file changes after generation: Metro caches the inlined SQL by this file's content. v3
import journal from './meta/_journal.json';
import m0000 from './0000_adorable_agent_zero.sql';
import m0001 from './0001_third_unicorn.sql';
import m0002 from './0002_sync.sql';
import m0003 from './0003_outbox_no_replace.sql';
import m0004 from './0004_settings_sync_keys.sql';
import m0005 from './0005_interest_settings.sql';

  export default {
    journal,
    migrations: {
      m0000,
m0001,
m0002,
m0003,
m0004,
m0005
    }
  }
  