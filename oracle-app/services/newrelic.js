/**
 * New Relic agent configuration.
 *
 * See lib/config/default.js in the agent distribution for a more complete
 * description of configuration variables and their potential values.
 */
exports.config = {
  /**
   * Array of application names.
   */
  app_name: [process.env.NEW_RELIC_APP_NAME || 'Oracle-Production-App'],
  
  /**
   * Your New Relic license key.
   */
  license_key: process.env.NEW_RELIC_LICENSE_KEY || 'dummy_key',
  
  /**
   * This setting controls distributed tracing.
   * Distributed tracing lets you see the path that a request takes through your
   * distributed system. Enabling distributed tracing changes the behavior of some
   * New Relic features, so carefully consult the transition guide before you enable
   * this feature: https://docs.newrelic.com/docs/transition-guide-distributed-tracing
   * Default is true.
   */
  distributed_tracing: {
    /**
     * Enables/disables distributed tracing.
     *
     * @env NEW_RELIC_DISTRIBUTED_TRACING_ENABLED
     */
    enabled: true
  },
  
  /**
   * Logging level. Options (in increasing order of verbosity):
   * off, fatal, error, warn, info, debug, trace
   */
  logging: {
    /**
     * Level at which to log. 'info' is a reasonable default.
     */
    level: process.env.NEW_RELIC_LOG_LEVEL || 'info',
    
    /**
     * Where to put the log file -- by default just logs to stdout
     */
    filepath: process.env.NEW_RELIC_LOG || 'stdout'
  },
  
  /**
   * When true, all request headers except for those listed in attributes.exclude
   * will be captured for all traces, unless otherwise specified in a destination's
   * attributes include/exclude lists.
   */
  allow_all_headers: true,
  
  attributes: {
    /**
     * Prefix of attributes to exclude from all destinations. Allows * as wildcard
     * at end.
     */
    exclude: [
      'request.headers.cookie',
      'request.headers.authorization',
      'request.headers.proxyAuthorization',
      'request.headers.setCookie*',
      'request.headers.x*',
      'response.headers.cookie',
      'response.headers.authorization',
      'response.headers.proxyAuthorization',
      'response.headers.setCookie*',
      'response.headers.x*'
    ]
  },
  
  /**
   * Transaction tracer settings
   */
  transaction_tracer: {
    /**
     * Whether to collect & submit slow transaction traces to New Relic
     */
    enabled: true,
    
    /**
     * Threshold (in milliseconds) above which transactions will be traced
     */
    transaction_threshold: 500,
    
    /**
     * Whether to explain SQL queries in transaction traces
     */
    explain_threshold: 500,
    
    /**
     * Maximum number of slow query samples to capture per harvest cycle
     */
    max_explain_statements: 5
  },
  
  /**
   * Slow query settings
   */
  slow_sql: {
    /**
     * Whether to collect slow SQL queries
     */
    enabled: true,
    
    /**
     * Threshold (in milliseconds) above which SQL queries will be captured
     */
    max_samples: 10
  },
  
  /**
   * Error collector settings
   */
  error_collector: {
    /**
     * Whether to capture errors
     */
    enabled: true,
    
    /**
     * List of HTTP error status codes the error tracer should ignore
     */
    ignore_status_codes: [404],
    
    /**
     * Maximum number of error events to report per harvest cycle
     */
    max_event_samples_stored: 100
  },
  
  /**
   * Browser monitoring settings
   */
  browser_monitoring: {
    /**
     * Whether to enable browser monitoring (for web apps)
     */
    enable: false
  },
  
  /**
   * Database instrumentation settings
   */
  datastore_tracer: {
    /**
     * Whether to collect database instance information
     */
    instance_reporting: {
      enabled: true
    },
    
    /**
     * Whether to collect database name in traces
     */
    database_name_reporting: {
      enabled: true
    }
  },
  
  /**
   * Application logging settings
   */
  application_logging: {
    /**
     * Whether to collect application logs
     */
    enabled: true,
    
    /**
     * Whether to forward application logs to New Relic
     */
    forwarding: {
      enabled: true,
      max_samples_stored: 10000
    },
    
    /**
     * Whether to collect log metrics
     */
    metrics: {
      enabled: true
    },
    
    /**
     * Whether to decorate logs with trace metadata
     */
    local_decorating: {
      enabled: true
    }
  }
};
