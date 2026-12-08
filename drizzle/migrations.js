// Bump this line when a .sql file changes after generation: Metro caches the inlined SQL by this file's content. v1
import journal from './meta/_journal.json';
import m0000 from './0000_adorable_agent_zero.sql';
import m0001 from './0001_third_unicorn.sql';
import m0002 from './0002_sync.sql';
import m0003 from './0003_outbox_no_replace.sql';

  export default {
    journal,
    migrations: {
      m0000,
m0001,
m0002,
m0003
    }
  }
  