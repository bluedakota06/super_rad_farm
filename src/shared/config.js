/* The farm's time zone. "Today", "this Saturday" and "available until" are all worked out in this zone,
   on the server and in the browser, so a customer in another zone (or the server in UTC) sees the same dates.
   Change it if the farm is somewhere else. Any IANA name works, e.g. 'America/New_York'. */
export const FARM_TZ = 'America/Chicago';
