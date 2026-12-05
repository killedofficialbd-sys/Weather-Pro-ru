/* Weather Pro V23 optional networking configuration.
 * Do not put Firebase private keys or long-lived service-account secrets here.
 * For networks where STUN-only WebRTC cannot connect, add TURN credentials
 * issued by your TURN provider. Prefer short-lived credentials from a token
 * endpoint instead of permanent credentials in a public static website.
 */
window.WP23_TURN_SERVERS = window.WP23_TURN_SERVERS || [];

/* Example shape (replace with real temporary credentials; this is not active):
window.WP23_TURN_SERVERS = [
  {
    urls: 'turns:turn.example.net:5349?transport=tcp',
    username: 'TEMPORARY_USERNAME',
    credential: 'TEMPORARY_CREDENTIAL'
  }
];
*/
