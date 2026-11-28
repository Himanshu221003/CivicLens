const cron = require('node-cron');
const { runOverdueEscalationCheck } = require('../services/escalationService');

let scheduledTask = null;

const startEscalationScheduler = () => {
  const cronExpr = process.env.ESCALATION_CRON || '*/15 * * * *';

  if (!cron.validate(cronExpr)) {
    console.warn(`[EscalationJob] Invalid cron expression "${cronExpr}". Falling back to */15 * * * *.`);
  }

  const activeExpr = cron.validate(cronExpr) ? cronExpr : '*/15 * * * *';

  scheduledTask = cron.schedule(activeExpr, async () => {
    try {
      const count = await runOverdueEscalationCheck();
      if (count > 0) {
        console.log(`[EscalationJob] Escalated ${count} overdue complaint(s).`);
      }
    } catch (error) {
      console.error('[EscalationJob] Error running escalation check:', error.message);
    }
  });

  // Also run once shortly after server startup
  setTimeout(async () => {
    try {
      const count = await runOverdueEscalationCheck();
      if (count > 0) {
        console.log(`[EscalationJob] Startup check escalated ${count} overdue complaint(s).`);
      }
    } catch (error) {
      console.error('[EscalationJob] Startup check failed:', error.message);
    }
  }, 3000);

  console.log(`[EscalationJob] Scheduled with cron "${activeExpr}"`);
  return scheduledTask;
};

module.exports = {
  startEscalationScheduler
};
