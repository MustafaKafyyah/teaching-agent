/**
 * Hand-made visuals, and the ideas they belong to. They cost nothing to open and
 * are the same for everyone; for any other idea the tutor can draw one.
 */
import type { Icon, Part, Scene, SimId, Step, Visual } from './visual.ts'

export interface Exhibit { id: string; group: Group; visual: Visual; /** Concept keys it explains. */ keys: string[] }
export const GROUPS = ['The web', 'Sign-in and security', 'Building systems', 'Data', 'Machine learning', 'AI and agents'] as const
export type Group = (typeof GROUPS)[number]

const p = (id: string, label: string, icon: Icon, detail?: string): Part => ({ id, label, icon, ...(detail ? { detail } : {}) })
/** 'a>b a>c' */
const moves = (s: string) => s.split(' ').filter(Boolean).map((m) => { const [from, to] = m.split('>'); return { from, to } })
const s = (route: string, title: string, note: string, more: Partial<Step> = {}): Step => ({ title, note, moves: moves(route), ...more })
const at = (focus: string, title: string, note: string, more: Partial<Step> = {}): Step => ({ title, note, focus: focus.split(' ').filter(Boolean), ...more })
const scene = (kind: Scene['kind'], title: string, parts: Part[], steps: Step[], links = ''): Scene => ({ kind, title, parts, steps, links: moves(links) })
const sim = (id: SimId, title: string): Visual => ({ kind: 'sim', sim: id, title })

const WEB: Exhibit[] = [
  { id: 'https', group: 'The web', keys: ['https', 'ssl-tls', 'encryption', 'how-does-the-internet-work', 'internet', 'networking-fundamentals'], visual: sim('https', 'Follow an HTTPS request') },
  { id: 'http', group: 'The web', keys: ['http', 'what-is-http', 'http-headers', 'http-methods', 'http-versions', 'learn-about-web-servers'], visual: sim('http', 'Follow an HTTP request') },
  {
    id: 'tcp', group: 'The web', keys: ['understand-tcp-ip'],
    visual: scene('sequence', 'How TCP delivers every byte', [p('you', 'Your computer', 'laptop'), p('server', 'Server', 'server')], [
      s('you>server', 'SYN', 'Your computer asks to talk and shares a starting number, so both sides can keep count of the bytes.', { wire: 'SYN  seq=1000' }),
      s('server>you', 'SYN-ACK', 'The server agrees, shares its own starting number, and confirms yours by adding one.', { wire: 'SYN, ACK  seq=5000  ack=1001' }),
      s('you>server', 'ACK', 'You confirm theirs. That is the three-way handshake: both sides now know the other can send and receive.', { wire: 'ACK  seq=1001  ack=5001' }),
      s('you>server', 'Bytes 1001 to 1100', 'Now data flows. Each segment is numbered by the position of its first byte.', { wire: 'seq=1001  len=100' }),
      s('you>server', 'Bytes 1101 to 1200, lost', 'Networks drop packets. IP makes no promises, so TCP has to notice.', { wire: 'seq=1101  len=100   (never arrives)' }),
      s('server>you', 'ACK 1101', 'The server says which byte it expects next. It never confirms the missing ones.', { wire: 'ACK  ack=1101' }),
      s('you>server', 'Bytes 1101 to 1200 again', 'With no confirmation after a while, your computer sends them again. The app on the other side never sees the gap.', { wire: 'seq=1101  len=100   (sent again)' }),
      s('server>you', 'ACK 1201', 'Everything arrived, in order. That reliability is what TCP adds on top of IP.', { wire: 'ACK  ack=1201' }),
    ]),
  },
  {
    id: 'dns', group: 'The web', keys: ['dns-and-how-it-works', 'basics-of-dns', 'what-is-domain-name', 'route53'],
    visual: scene('sequence', 'How DNS finds an address', [p('you', 'Browser', 'laptop'), p('res', 'Resolver', 'search'), p('root', 'Root', 'globe'), p('tld', '.example servers', 'server'), p('auth', 'Site\'s name server', 'database')], [
      s('you>res', 'Where is shop.example?', 'Your browser and computer check their own memory first. If they don\'t know, they ask a resolver, often run by your internet provider.'),
      s('res>root', 'Who handles .example?', 'With nothing cached, the resolver starts at the top of the name, reading it right to left.'),
      s('root>res', 'Ask these servers', 'The root doesn\'t know the address. It knows who runs each ending, like .com or .org.'),
      s('res>tld', 'Who handles shop.example?', 'The resolver repeats the question one level down.'),
      s('tld>res', 'Ask its name server', 'The ending\'s servers know which name server the site\'s owner chose.'),
      s('res>auth', 'Address of shop.example?', 'Finally it asks the server that holds the real records.'),
      s('auth>res', '203.0.113.10, keep 300 s', 'The answer comes with a time to live: how long it may be remembered. That\'s why DNS changes take time to spread.', { wire: 'shop.example.  300  IN  A  203.0.113.10' }),
      s('res>you', '203.0.113.10', 'The resolver caches the answer and passes it on. The next person who asks gets it straight away.'),
    ]),
  },
  {
    id: 'cors', group: 'The web', keys: ['cors'],
    visual: scene('sequence', 'What CORS checks', [p('page', 'Page from app.example', 'code'), p('browser', 'Browser', 'globe'), p('api', 'api.example', 'server')], [
      s('page>browser', 'fetch() with JSON', 'A script on app.example wants to send JSON to api.example. That\'s a different origin, so the browser gets careful.', { wire: "fetch('https://api.example/orders', {\n  method: 'POST',\n  headers: { 'Content-Type': 'application/json' },\n  body: '{\"item\": 7}'\n})" }),
      s('browser>api', 'OPTIONS: is this allowed?', 'Because JSON is not a "simple" request, the browser first sends a preflight. No order has been sent yet.', { wire: 'OPTIONS /orders HTTP/1.1\nOrigin: https://app.example\nAccess-Control-Request-Method: POST\nAccess-Control-Request-Headers: content-type' }),
      s('api>browser', 'Yes, for app.example', 'The server names who may call it. If this answer were missing, the browser would stop here.', { wire: 'HTTP/1.1 204 No Content\nAccess-Control-Allow-Origin: https://app.example\nAccess-Control-Allow-Methods: POST\nAccess-Control-Allow-Headers: content-type' }),
      s('browser>api', 'POST /orders', 'Permission granted, so the real request goes out.', { wire: 'POST /orders HTTP/1.1\nOrigin: https://app.example\nContent-Type: application/json\n\n{"item": 7}' }),
      s('api>browser', '201 Created', 'The real response needs the allow header too.', { wire: 'HTTP/1.1 201 Created\nAccess-Control-Allow-Origin: https://app.example' }),
      s('browser>page', 'Response handed over', 'The browser enforces all of this, not the server. Tools like curl ignore CORS, so it never replaces real authentication.'),
    ]),
  },
  {
    id: 'websocket', group: 'The web', keys: ['web-sockets', 'real-time-apis', 'real-time-data'],
    visual: scene('sequence', 'A WebSocket stays open', [p('a', 'Browser', 'laptop'), p('server', 'Server', 'server')], [
      s('a>server', 'Can we switch to WebSocket?', 'It starts as an ordinary HTTP request with an Upgrade header.', { wire: 'GET /chat HTTP/1.1\nHost: chat.example\nUpgrade: websocket\nConnection: Upgrade\nSec-WebSocket-Version: 13\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==' }),
      s('server>a', '101 Switching Protocols', 'The server agrees. From here the same connection stops speaking HTTP.', { wire: 'HTTP/1.1 101 Switching Protocols\nUpgrade: websocket\nConnection: Upgrade\nSec-WebSocket-Accept: s3pPLMBiTxaQ9kYGzzhZRbK+xOo=' }),
      s('a>server', '"Hi everyone"', 'Either side can send small messages whenever it likes, with no new request.'),
      s('server>a', '"Sam: hello!"', 'The server speaks first here. Plain HTTP can\'t do that.'),
      s('server>a', '"Ana is typing"', 'More updates arrive on the same connection.'),
      s('server>a', 'Ping', 'A quiet check that the other side is still there. The browser answers with a pong by itself.'),
      s('a>server', 'Close', 'Either side can end it. The cost: the server holds a connection open for every person online.'),
    ]),
  },
  {
    id: 'webhooks', group: 'The web', keys: ['webhooks-vs-polling', 'long-short-polling'],
    visual: scene('sequence', 'Asking again and again, or being told', [p('you', 'Your app', 'code'), p('pay', 'Payment service', 'server')], [
      s('you>pay', 'Paid yet?', 'Polling: your app asks on a timer.', { wire: 'GET /payments/42' }),
      s('pay>you', 'Not yet', 'Most answers are a waste of a request.', { wire: '{"status": "pending"}' }),
      s('you>pay', 'Paid yet?', 'Ask more often and you waste more. Ask less often and you find out later.', { wire: 'GET /payments/42' }),
      s('pay>you', 'Not yet', 'Long polling softens this: the server holds the question open until it has news or a time limit passes.', { wire: '{"status": "pending"}' }),
      s('you>pay', 'Tell me at this address', 'A webhook flips it. You register a URL once.', { wire: 'POST /webhooks\n{"url": "https://you.example/paid"}' }),
      s('pay>pay', 'Customer pays', 'Meanwhile, your app does nothing at all.'),
      s('pay>you', 'Payment 42 is paid', 'The service calls you the moment it happens. Check its signature, since anyone could post to that address.', { wire: 'POST /paid HTTP/1.1\nX-Signature: 9f86d081884c...\n\n{"id": 42, "status": "paid"}' }),
      s('you>pay', '200 OK', 'Answer quickly. If you don\'t, most services try again, so be ready to receive the same event twice.'),
    ]),
  },
  {
    id: 'http-caching', group: 'The web', keys: ['http-caching'],
    visual: scene('sequence', 'How a browser avoids downloading twice', [p('you', 'Browser', 'laptop'), p('server', 'Server', 'server')], [
      s('you>server', 'GET logo.svg', 'First visit. The browser has nothing saved.'),
      s('server>you', '200, 40 KB', 'The file comes with two notes: how long it\'s fresh, and a fingerprint of this version.', { wire: 'HTTP/1.1 200 OK\nCache-Control: max-age=3600\nETag: "v7"\n\n(40 KB)' }),
      s('you>you', 'Use the saved copy', 'Within the hour the browser doesn\'t even ask. The fastest request is the one you never make.'),
      s('you>server', 'Still "v7"?', 'After an hour the copy is stale, so the browser checks the fingerprint.', { wire: 'GET /logo.svg HTTP/1.1\nIf-None-Match: "v7"' }),
      s('server>you', '304 Not Modified', 'Nothing changed, so nothing is sent again. The saved copy is fresh for another hour.', { wire: 'HTTP/1.1 304 Not Modified\nETag: "v7"\nCache-Control: max-age=3600' }),
    ]),
  },
  {
    id: 'sse', group: 'The web', keys: ['server-sent-events', 'streaming-responses', 'streamed-responses', 'backend/integration-patterns/streaming'],
    visual: scene('sequence', 'A reply that arrives as it is written', [p('you', 'Browser', 'laptop'), p('app', 'Your server', 'server'), p('ai', 'AI model', 'brain')], [
      s('you>app', '"Explain DNS"', 'One ordinary request. The browser says it can take a stream.', { wire: 'POST /chat HTTP/1.1\nAccept: text/event-stream' }),
      s('app>ai', 'Same question, streaming on', 'Your server asks the model to send pieces as soon as it has them.'),
      s('ai>app', '"DNS"', 'The model writes one token after another, so the first is ready long before the last.'),
      s('app>you', '"DNS"', 'Your server passes it straight on and leaves the response open. This is server-sent events: plain text, one way.', { wire: 'data: {"text": "DNS"}\n\n' }),
      s('ai>app', '" turns names"', 'More pieces arrive.'),
      s('app>you', '" turns names"', 'You\'re already reading. The total time hasn\'t changed, but the wait feels far shorter.', { wire: 'data: {"text": " turns names"}\n\n' }),
      s('app>you', 'Done', 'A final event says it\'s finished, so the page can tell a complete answer from a dropped connection.', { wire: 'event: done\ndata: {}\n\n' }),
    ]),
  },
  {
    id: 'browser', group: 'The web', keys: ['browsers-and-how-they-work', 'html', 'css', 'javascript', 'frontend-basics', 'javascript-typescript', 'frontend-skills'],
    visual: scene('graph', 'From HTML to pixels', [p('html', 'HTML', 'file'), p('css', 'CSS', 'file'), p('dom', 'Page tree (DOM)', 'code'), p('style', 'Style rules', 'gear'), p('lay', 'Layout', 'box'), p('paint', 'Paint', 'globe'), p('js', 'JavaScript', 'code')], [
      s('html>dom', 'Read the HTML', 'The browser turns tags into a tree of elements. It starts before the whole file has arrived.'),
      s('css>style', 'Read the CSS', 'Stylesheets turn into rules. The browser waits for them, so you don\'t see a bare page flash by.'),
      s('dom>lay style>lay', 'Work out sizes', 'Tree plus rules gives every box its size and position.'),
      s('lay>paint', 'Fill in the pixels', 'Text, colours and images are drawn. Now you see the page.'),
      s('js>dom', 'JavaScript changes the tree', 'You click "Add", and a script puts a new element in the tree.'),
      s('dom>lay lay>paint', 'Only what changed', 'The browser redoes layout and paint where needed. Doing this hundreds of times in a row is what makes a page stutter.'),
    ], 'html>dom css>style dom>lay style>lay lay>paint js>dom'),
  },
  {
    id: 'react', group: 'The web', keys: ['full-stack/react', 'forward-deployed-engineer/frontend-skills/react'],
    visual: scene('graph', 'What React does when you click', [p('ui', 'What you see', 'laptop'), p('ev', 'Click handler', 'code'), p('state', 'State', 'database'), p('comp', 'Component', 'gear'), p('diff', 'Compare', 'search')], [
      s('ui>ev', 'You click "+1"', 'The button calls a function you wrote.'),
      s('ev>state', 'setCount(1)', 'You don\'t touch the page. You tell React that a value changed.', { wire: 'const [count, setCount] = useState(0)\n<button onClick={() => setCount(count + 1)}>{count}</button>' }),
      s('state>comp', 'Render again', 'React runs your component function again with the new value. It returns a description of the screen, not the screen itself.'),
      s('comp>diff', 'Compare with last time', 'Old description against new: only the number differs.'),
      s('diff>ui', 'Change just that', 'React updates one piece of text and leaves the rest of the page alone.'),
    ], 'ui>ev ev>state state>comp comp>diff diff>ui'),
  },
  {
    id: 'crud', group: 'The web', keys: ['restful-apis', 'crud-operations', 'apis', 'what-are-apis', 'learn-about-apis', 'resource-modeling', 'building-json-restful-apis', 'http-status-codes', 'rest-api-knowledge', 'json-apis', 'simple-json-apis', 'apis-design', 'backend-skills'],
    visual: scene('table', 'What each request does to the data', [], [
      at('', 'GET /books', 'Read. It changes nothing, so it\'s safe to repeat and to cache.', { wire: 'GET /books  ->  200 OK', columns: ['ID', 'Title', 'Copies'], rows: [['1', 'Dune', '4'], ['2', 'Emma', '2']] }),
      at('', 'POST /books', 'Create. The server picks the ID and says where the new book lives. Send it twice and you get two books.', { wire: 'POST /books  {"title": "Ulysses", "copies": 1}  ->  201 Created\nLocation: /books/3', columns: ['ID', 'Title', 'Copies'], rows: [['1', 'Dune', '4'], ['2', 'Emma', '2'], ['3', 'Ulysses', '1']], mark: [2] }),
      at('', 'PATCH /books/2', 'Change part of it. PUT would replace the whole book instead.', { wire: 'PATCH /books/2  {"copies": 5}  ->  200 OK', columns: ['ID', 'Title', 'Copies'], rows: [['1', 'Dune', '4'], ['2', 'Emma', '5'], ['3', 'Ulysses', '1']], mark: [1] }),
      at('', 'DELETE /books/1', 'Remove. There\'s nothing left to send back, hence 204.', { wire: 'DELETE /books/1  ->  204 No Content', columns: ['ID', 'Title', 'Copies'], rows: [['2', 'Emma', '5'], ['3', 'Ulysses', '1']] }),
      at('', 'GET /books/1', 'Status codes tell you whose problem it is: 4xx means the request was wrong, 5xx means the server failed.', { wire: 'GET /books/1  ->  404 Not Found', columns: ['ID', 'Title', 'Copies'], rows: [['2', 'Emma', '5'], ['3', 'Ulysses', '1']] }),
    ]),
  },
]

const SECURITY: Exhibit[] = [
  {
    id: 'oauth', group: 'Sign-in and security', keys: ['oauth', 'oauth-2-0', 'authorization-oauth', 'delegated-auth', 'openid', 'oidc'],
    visual: scene('sequence', 'What happens when you choose "Sign in with..."', [p('you', 'Your browser', 'laptop'), p('app', 'Photo app', 'code'), p('auth', 'Sign-in service', 'shield'), p('api', 'Photo storage', 'database')], [
      s('you>app', 'Sign in', 'The photo app wants to read your stored photos, and should never see your password.'),
      s('app>you', 'Go to the sign-in service', 'It redirects you, naming what it wants, and includes a hash of a secret it just made up (PKCE).', { wire: '302 Found\nLocation: https://auth.example/authorize\n  ?response_type=code\n  &client_id=photo-app\n  &redirect_uri=https://photo.example/done\n  &scope=photos.read\n  &state=x7Kp\n  &code_challenge=E9Melhoa2Ow...\n  &code_challenge_method=S256' }),
      s('you>auth', 'Password, and "Allow"', 'You sign in on the service\'s own page and approve reading photos, nothing more.'),
      s('auth>you', 'Here is a one-time code', 'You\'re sent back with a short-lived code. It\'s useless by itself.', { wire: '302 Found\nLocation: https://photo.example/done?code=SplxlOBe&state=x7Kp' }),
      s('you>app', 'Code delivered', 'The app checks that state matches what it sent, so nobody can slip in a different login.'),
      s('app>auth', 'Code + original secret', 'Server to server, the app swaps the code for a token. The secret proves it\'s the app that started this.', { wire: 'POST /token\ngrant_type=authorization_code\ncode=SplxlOBe\nredirect_uri=https://photo.example/done\nclient_id=photo-app\ncode_verifier=dBjftJeZ4CVP...' }),
      s('auth>app', 'Access token', 'Limited in time and in what it can do. OpenID Connect adds an ID token here that says who you are.', { wire: '{"access_token": "2YotnFZF...", "expires_in": 3600, "scope": "photos.read"}' }),
      s('app>api', 'Photos, please', 'The token goes with each request, and your password was never shared.', { wire: 'GET /photos\nAuthorization: Bearer 2YotnFZF...' }),
      s('api>app', 'Your photos', 'The storage checks the token and its scope, then answers.'),
    ]),
  },
  {
    id: 'jwt', group: 'Sign-in and security', keys: ['jwt', 'token-authentication'],
    visual: scene('sequence', 'How a signed token works', [p('you', 'Browser', 'laptop'), p('auth', 'Login server', 'key'), p('api', 'Orders API', 'server')], [
      s('you>auth', 'Email and password', 'You prove who you are once.'),
      s('auth>auth', 'Write and sign', 'The server writes down a few facts and signs them with its private key.', { wire: 'header:   {"alg": "RS256"}\npayload:  {"sub": "user-42", "role": "buyer", "exp": 1767225600}\nsignature: sign(header + payload, private key)' }),
      s('auth>you', 'Here is your token', 'Three parts joined by dots. It\'s signed, not hidden: anyone holding it can read the payload, so never put secrets in it.', { wire: 'eyJhbGciOi... . eyJzdWIiOi... . kX9f2Lq...' }),
      s('you>api', 'Orders, and my token', 'The token goes along with every request.', { wire: 'GET /orders\nAuthorization: Bearer eyJhbGciOi...' }),
      s('api>api', 'Check the signature', 'The API verifies it with the public key. No database and no call to the login server.'),
      s('api>you', 'Your orders', 'If someone changed "buyer" to "admin", the signature wouldn\'t match and they\'d get a 401.'),
      s('api>api', 'Expiry is the catch', 'Nobody has to be asked, so a stolen token works until it expires. That\'s why they\'re kept short-lived.'),
    ]),
  },
  {
    id: 'session', group: 'Sign-in and security', keys: ['cookie-based-auth', 'session-based-auth', 'cookies', 'backend/learn-about-apis/authentication', 'authentication-methods'],
    visual: scene('sequence', 'How a site remembers you', [p('you', 'Browser', 'laptop'), p('app', 'Website', 'server'), p('store', 'Session store', 'database')], [
      s('you>app', 'Email and password', 'HTTP has no memory. Each request arrives as if from a stranger, so something has to carry your identity.'),
      s('app>store', 'Save session 8f2c', 'After checking your password, the site makes a long random ID and notes who it belongs to.'),
      s('app>you', 'Cookie: 8f2c', 'Only the ID goes to you. HttpOnly keeps scripts from reading it, Secure keeps it on HTTPS.', { wire: 'HTTP/1.1 200 OK\nSet-Cookie: session=8f2c...; HttpOnly; Secure; SameSite=Lax' }),
      s('you>app', 'My account, and the cookie', 'From now on the browser attaches the cookie by itself.', { wire: 'GET /account\nCookie: session=8f2c...' }),
      s('app>store', 'Who is 8f2c?', 'The site looks it up every time.'),
      s('store>app', 'User 42', 'This lookup is the cost of sessions, and also the benefit.'),
      s('app>you', 'Hello again', 'To sign you out everywhere, the site just deletes the session. The cookie is then worthless.'),
    ]),
  },
]

const SYSTEMS: Exhibit[] = [
  { id: 'rate-limit', group: 'Building systems', keys: ['rate-limiting', 'rate-limiting-throttling', 'throttling', 'ai-agents/agents-in-production/rate-limits'], visual: sim('rate-limit', 'Fill and drain a rate limit') },
  { id: 'balancer', group: 'Building systems', keys: ['load-balancing', 'horizontal-vs-vertical-scaling', 'building-for-scale', 'loadshifting'], visual: sim('balancer', 'Spread requests across servers') },
  {
    id: 'cache', group: 'Building systems', keys: ['caching', 'redis', 'memcached', 'caching-strategies'],
    visual: scene('graph', 'What a cache saves you', [p('app', 'Your app', 'server'), p('cache', 'Cache', 'cache'), p('db', 'Database', 'database')], [
      s('app>cache', 'Got product 7?', 'The app looks in the cache first, because memory is much quicker than a database query.'),
      s('cache>app', 'No: a miss', 'Nothing there yet.'),
      s('app>db', 'Ask the database', 'So the app does the slow thing, once.'),
      s('db>app', 'Here is product 7', 'It can already answer the visitor.'),
      s('app>cache', 'Save it for 60 seconds', 'It also leaves a copy with an expiry time.'),
      s('app>cache', 'Next visitor: product 7?', 'Someone else opens the same page.'),
      s('cache>app', 'Yes: a hit', 'The database never hears about it. On a popular page this is almost every request.'),
      s('app>db app>cache', 'The price changes', 'Update the database, then delete the cached copy. Forget the second part and people see the old price until it expires.'),
    ], 'app>cache app>db'),
  },
  {
    id: 'queue', group: 'Building systems', keys: ['message-brokers', 'messaging-queues', 'rabbitmq', 'rabbit-mq', 'aws-sqs', 'messaging-systems', 'what-and-why-use-them', 'async-vs-sync-communication', 'synchronous-vs-asynchronous-apis', 'event-driven-architecture'],
    visual: scene('graph', 'Work that can wait goes in a queue', [p('shop', 'Shop', 'server'), p('queue', 'Queue', 'queue'), p('w1', 'Worker 1', 'gear'), p('w2', 'Worker 2', 'gear'), p('mail', 'Email service', 'mail')], [
      s('shop>queue', 'Order placed', 'The shop drops a message in the queue and tells the customer "thanks" at once. It doesn\'t wait for the email.'),
      s('queue>w1', 'A worker takes it', 'The message is hidden from the other workers while this one is busy.'),
      s('w1>mail', 'Send the receipt', 'The slow part happens out of the customer\'s sight.'),
      s('w1>queue', 'Done', 'Only after this confirmation is the message removed for good.'),
      s('shop>queue', 'A sudden rush', 'A sale starts and messages pile up. The queue absorbs the spike and the shop stays fast.'),
      s('queue>w1 queue>w2', 'Add workers', 'More workers drain it faster, with no change to the shop.'),
      at('w2 queue', 'A worker crashes', 'It never confirmed, so the message goes back in the queue and someone else picks it up. The same message can be handled twice, so make that harmless.'),
    ], 'shop>queue queue>w1 queue>w2 w1>mail w2>mail'),
  },
  {
    id: 'kafka', group: 'Building systems', keys: ['kafka', 'apache-kafka', 'messages-vs-streams', 'data-engineer/types-of-data-ingestion/realtime'],
    visual: scene('table', 'A log that several readers share', [], [
      at('', 'Events are added to the end', 'Kafka keeps an ordered log. Producers only ever append, and each event gets the next number, its offset.', { columns: ['Offset', 'Event', 'Billing reads', 'Analytics reads'], rows: [['0', 'order placed', '', ''], ['1', 'order paid', '', '']], mark: [1] }),
      at('', 'Billing starts reading', 'Reading doesn\'t remove anything. Billing just remembers how far it got.', { columns: ['Offset', 'Event', 'Billing reads', 'Analytics reads'], rows: [['0', 'order placed', 'read', ''], ['1', 'order paid', 'next', '']], mark: [0] }),
      at('', 'New events keep arriving', 'Producers never wait for readers.', { columns: ['Offset', 'Event', 'Billing reads', 'Analytics reads'], rows: [['0', 'order placed', 'read', ''], ['1', 'order paid', 'next', ''], ['2', 'order shipped', '', '']], mark: [2] }),
      at('', 'Analytics joins later', 'It starts from the beginning, at its own pace, without disturbing Billing. A plain queue can\'t do this: once a message is handled there, it\'s gone.', { columns: ['Offset', 'Event', 'Billing reads', 'Analytics reads'], rows: [['0', 'order placed', 'read', 'next'], ['1', 'order paid', 'read', ''], ['2', 'order shipped', 'next', '']], mark: [0] }),
      at('', 'Found a bug? Read it again', 'Fix your code, move the offset back to 0, and replay. Old events are deleted only when their retention time runs out.', { columns: ['Offset', 'Event', 'Billing reads', 'Analytics reads'], rows: [['0', 'order placed', 'next again', 'read'], ['1', 'order paid', '', 'read'], ['2', 'order shipped', '', 'next']], mark: [0] }),
    ]),
  },
  {
    id: 'circuit', group: 'Building systems', keys: ['circuit-breaker', 'graceful-degradation', 'failure-modes', 'backpressure'],
    visual: scene('graph', 'A circuit breaker trips, then recovers', [p('app', 'Checkout', 'server'), p('cb', 'Circuit breaker', 'shield'), p('pay', 'Reviews service', 'cloud'), p('plan', 'Fallback', 'box')], [
      s('app>cb cb>pay', 'Closed: calls go through', 'While things work, the breaker just passes calls along and counts failures.'),
      s('cb>pay', 'Calls start timing out', 'The service is in trouble. Each call now ties up checkout for seconds.'),
      at('cb', 'Too many failures: open', 'The breaker trips. This protects checkout, and gives the struggling service room to recover.'),
      s('app>cb cb>plan', 'Fail fast, use a fallback', 'Calls no longer go out. The page shows "reviews unavailable" and people can still buy.'),
      s('cb>pay', 'Half-open: try one', 'After a pause, a single test call goes through.'),
      s('pay>cb', 'It worked', 'The breaker closes and traffic returns to normal. If the test had failed, it would stay open and wait again.'),
    ], 'app>cb cb>pay cb>plan'),
  },
  {
    id: 'idempotency', group: 'Building systems', keys: ['idempotency', 'error-handling-retries', 'retries-error-recovery'],
    visual: scene('sequence', 'Retrying without paying twice', [p('app', 'Your app', 'laptop'), p('api', 'Payment API', 'server'), p('db', 'Key store', 'database')], [
      s('app>api', 'Pay $20, key abc', 'The app makes up a unique key for this one payment and sends it along.', { wire: 'POST /payments\nIdempotency-Key: abc\n\n{"amount": 2000}' }),
      s('api>db', 'Save abc: paid', 'The API takes the money and records the result under that key.'),
      s('api>app', 'Reply is lost', 'The network drops. From the app\'s side, "it failed" and "it worked but I never heard" look identical.'),
      s('app>api', 'Pay $20, key abc, again', 'So it retries, with the same key.', { wire: 'POST /payments\nIdempotency-Key: abc\n\n{"amount": 2000}' }),
      s('api>db', 'Seen abc?', 'The API looks up the key before doing anything.'),
      s('db>api', 'Yes, already paid', 'No second charge.'),
      s('api>app', 'Paid', 'The app gets the original result. However many times it asks, the customer pays once.'),
    ]),
  },
  {
    id: 'containers', group: 'Building systems', keys: ['docker', 'containers', 'lxc', 'containers-orchestration'],
    visual: scene('stack', 'What sits inside a container', [
      p('app', 'Your app', 'code', 'The code you wrote'), p('libs', 'Libraries and runtime', 'box', 'For example Node or Python, at the exact version you tested'),
      p('engine', 'Container runtime', 'gear', 'Starts containers and keeps them apart'), p('os', 'Host operating system', 'server', 'One kernel, shared by every container'), p('hw', 'Hardware', 'database', 'Real CPU, memory and disk'),
    ], [
      at('app libs', 'The container is only the top', 'It packs your app with everything it needs to run, so it behaves the same on your laptop and in production.'),
      at('engine', 'The runtime draws the walls', 'Each container gets its own view of files, processes and network, plus limits on CPU and memory.'),
      at('os', 'The kernel is shared', 'A virtual machine would add a whole second operating system here. Containers don\'t, which is why they start in about a second.'),
      at('os app', 'Sharing has a price', 'The walls are thinner than a virtual machine\'s. For code you don\'t trust, people often add a stronger sandbox.'),
      at('app libs', 'Throw it away, start another', 'Containers are meant to be replaced. Keep data outside them, in a volume or a database.'),
    ]),
  },
  {
    id: 'ci', group: 'Building systems', keys: ['ci-cd', 'github-actions', 'gitlab-ci', 'circle-ci'],
    visual: scene('graph', 'From a push to production', [p('dev', 'You push', 'user'), p('build', 'Build', 'gear'), p('test', 'Tests', 'search'), p('stage', 'Staging', 'cloud'), p('prod', 'Production', 'globe')], [
      s('dev>build', 'A push starts it', 'Nobody has to remember the steps. A clean machine fetches your code and builds it.'),
      s('build>test', 'Run the tests', 'Every change gets the same checks, small or large.'),
      s('test>dev', 'Something fails', 'You hear within minutes, while the change is still fresh in your mind. Nothing was released.'),
      s('dev>build build>test', 'Fix and push again', 'The whole thing runs again from the start.'),
      s('test>stage', 'Release to staging', 'The exact build that passed goes to a copy of production.'),
      s('stage>prod', 'Release for real', 'Continuous delivery waits for a person to press the button. Continuous deployment does this step by itself.'),
      s('prod>stage', 'Keep a way back', 'Watch for errors after release. Rolling back means putting out the previous build again.'),
    ], 'dev>build build>test test>stage stage>prod test>dev'),
  },
  {
    id: 'gateway', group: 'Building systems', keys: ['api-gateways', 'microservices', 'microservices-architecture', 'llm-gateway', 'ai-gateway'],
    visual: scene('graph', 'One front door for many services', [p('app', 'App', 'laptop'), p('gate', 'Gateway', 'shield'), p('user', 'Accounts', 'user'), p('order', 'Orders', 'box'), p('stock', 'Stock', 'database')], [
      s('app>gate', 'One address', 'The app knows only the gateway, not which services exist behind it.'),
      at('gate', 'Shared checks', 'Sign-in, rate limits and logging happen once, here, instead of in every service.'),
      s('gate>order', 'Route it', 'The path decides where it goes: /orders to Orders.'),
      s('order>stock', 'Services talk too', 'Orders asks Stock over the network. In a single app this was a function call; now it can be slow or fail.'),
      s('order>gate gate>app', 'Answer', 'The reply goes back through the gateway.'),
      at('stock', 'Change one at a time', 'Each service can be released and scaled by itself. That freedom is what you pay for with extra network calls.'),
    ], 'app>gate gate>user gate>order order>stock'),
  },
  {
    id: 'git', group: 'Building systems', keys: ['git', 'git-and-github', 'github', 'version-control-systems', 'repo-hosting-services', 'gitlab', 'git-terminal-usage'],
    visual: scene('graph', 'Where your changes live in Git', [p('work', 'Your files', 'file'), p('stage', 'Staging area', 'box'), p('repo', 'Local history', 'database'), p('remote', 'GitHub', 'cloud'), p('mate', 'Teammate', 'user')], [
      at('work', 'You edit a file', 'Git notices the change but hasn\'t saved it. If you delete it now, it\'s gone.', { wire: 'git status' }),
      s('work>stage', 'git add', 'Choose what goes into the next snapshot. You can leave half-finished files out.', { wire: 'git add menu.js' }),
      s('stage>repo', 'git commit', 'The snapshot joins your history, with a message saying why. It exists only on your computer.', { wire: 'git commit -m "Close the menu on Escape"' }),
      s('repo>remote', 'git push', 'Now others can get it, and it survives your laptop.', { wire: 'git push' }),
      s('mate>remote', 'A teammate pushes too', 'Their commit reaches GitHub before your next one.'),
      s('remote>repo', 'git pull', 'You fetch their work and merge it with yours. If you both changed the same lines, Git asks you to choose.', { wire: 'git pull' }),
    ], 'work>stage stage>repo repo>remote mate>remote'),
  },
  {
    id: 'kubernetes', group: 'Building systems', keys: ['kubernetes', 'google-cloud-gke', 'aws-eks', 'cluster-management-tools', 'declarative-vs-imperative', 'replicasets'],
    visual: scene('table', 'Kubernetes keeps things the way you asked', [], [
      at('', 'You say what you want', 'Not "start three copies", but "there should be three". Kubernetes works out the rest.', { wire: 'replicas: 3', columns: ['Copy', 'Machine', 'State'], rows: [] }),
      at('', 'It finds room', 'The scheduler puts each copy on a machine with enough free memory and CPU.', { columns: ['Copy', 'Machine', 'State'], rows: [['web-1', 'A', 'running'], ['web-2', 'B', 'running'], ['web-3', 'C', 'running']], mark: [0, 1, 2] }),
      at('', 'Machine B dies', 'Three wanted, two running. Kubernetes compares wish and reality all the time.', { columns: ['Copy', 'Machine', 'State'], rows: [['web-1', 'A', 'running'], ['web-2', 'B', 'lost'], ['web-3', 'C', 'running']], mark: [1] }),
      at('', 'A new copy appears', 'Nobody was woken up. After waiting to be sure the machine is really gone, it starts a replacement elsewhere.', { columns: ['Copy', 'Machine', 'State'], rows: [['web-1', 'A', 'running'], ['web-3', 'C', 'running'], ['web-4', 'A', 'running']], mark: [2] }),
      at('', 'Change the wish', 'Ask for two and it stops one. Everything works this way: you edit the goal, not the steps.', { wire: 'replicas: 2', columns: ['Copy', 'Machine', 'State'], rows: [['web-1', 'A', 'running'], ['web-3', 'C', 'running']] }),
    ]),
  },
]

const DATA: Exhibit[] = [
  { id: 'index', group: 'Data', keys: ['database-indexes', 'indexing', 'profiling-performance'], visual: sim('index', 'Find a row with and without an index') },
  {
    id: 'pipeline', group: 'Data', keys: ['data-pipelines', 'data-engineering-lifecycle', 'what-is-data-engineering', 'extract-data', 'transform-data', 'load-data', 'glue-etl', 'data-factory-etl', 'data-ingestion', 'types-of-data-ingestion', 'data-engineer/types-of-data-ingestion/batch', 'what-is-data-warehouse', 'data-warehouse', 'apache-airflow', 'airflow'],
    visual: scene('graph', 'A nightly data pipeline', [p('app', 'Shop database', 'database'), p('logs', 'Website logs', 'file'), p('raw', 'Raw storage', 'cloud'), p('clean', 'Transform', 'gear'), p('wh', 'Warehouse', 'database'), p('dash', 'Dashboard', 'chart')], [
      s('app>raw logs>raw', 'Extract', 'Overnight, copy the new data out of each source. Working on a copy keeps heavy queries away from the live shop.'),
      at('raw', 'Keep it untouched', 'Store it exactly as it came. If a later step has a bug, you can start again from here.'),
      s('raw>clean', 'Transform', 'Fix types, drop duplicates, and join orders to visits.'),
      at('clean', 'Check before you trust', 'Did today bring about as many rows as usual? Are any prices missing? Stop here rather than publish wrong numbers.'),
      s('clean>wh', 'Load', 'Write into tables shaped for questions. Do it so that running twice doesn\'t double the rows.'),
      s('wh>dash', 'Serve', 'People finally see it. Many teams now load first and transform inside the warehouse: ELT rather than ETL.'),
    ], 'app>raw logs>raw raw>clean clean>wh wh>dash'),
  },
  {
    id: 'transaction', group: 'Data', keys: ['transactions', 'acid'],
    visual: scene('table', 'Moving money safely', [], [
      at('', 'Before', 'Ana sends Ben $30. That takes two changes, and doing only one of them would lose money.', { columns: ['Account', 'Saved balance', 'Inside the transaction'], rows: [['Ana', '$100', ''], ['Ben', '$50', '']] }),
      at('', 'BEGIN, take $30 from Ana', 'The change is made inside the transaction. At the usual isolation levels nobody else sees it yet.', { columns: ['Account', 'Saved balance', 'Inside the transaction'], rows: [['Ana', '$100', '$70'], ['Ben', '$50', '']], mark: [0], wire: "BEGIN;\nUPDATE accounts SET balance = balance - 30 WHERE name = 'Ana';" }),
      at('', 'The power goes out', 'Right between the two changes. This is the moment transactions exist for.', { columns: ['Account', 'Saved balance', 'Inside the transaction'], rows: [['Ana', '$100', 'gone'], ['Ben', '$50', '']], mark: [0] }),
      at('', 'Back as it was', 'On restart the unfinished work is undone. All or nothing: that\'s the A in ACID, atomicity.', { columns: ['Account', 'Saved balance', 'Inside the transaction'], rows: [['Ana', '$100', ''], ['Ben', '$50', '']] }),
      at('', 'Try again: both changes', 'This time both updates run.', { columns: ['Account', 'Saved balance', 'Inside the transaction'], rows: [['Ana', '$100', '$70'], ['Ben', '$50', '$80']], mark: [0, 1], wire: "BEGIN;\nUPDATE accounts SET balance = balance - 30 WHERE name = 'Ana';\nUPDATE accounts SET balance = balance + 30 WHERE name = 'Ben';" }),
      at('', 'COMMIT', 'Both become real together, and they survive a crash from here on. The total is still $150.', { columns: ['Account', 'Saved balance', 'Inside the transaction'], rows: [['Ana', '$70', ''], ['Ben', '$80', '']], mark: [0, 1], wire: 'COMMIT;' }),
    ]),
  },
  {
    id: 'normalize', group: 'Data', keys: ['normalization', 'data-normalization', 'data-modeling', 'data-modelling-techniques'],
    visual: scene('table', 'Why you split one table into two', [], [
      at('', 'Everything in one table', 'It looks convenient. Notice that Ana\'s email is stored twice.', { columns: ['Order', 'Customer', 'Email', 'Item'], rows: [['1', 'Ana', 'ana@old.example', 'Lamp'], ['2', 'Ben', 'ben@mail.example', 'Desk'], ['3', 'Ana', 'ana@old.example', 'Chair']], mark: [0, 2] }),
      at('', 'Ana changes her email', 'One row gets updated and the other is missed. Which one is true now?', { columns: ['Order', 'Customer', 'Email', 'Item'], rows: [['1', 'Ana', 'ana@new.example', 'Lamp'], ['2', 'Ben', 'ben@mail.example', 'Desk'], ['3', 'Ana', 'ana@old.example', 'Chair']], mark: [0, 2] }),
      at('', 'Give customers their own table', 'Each fact now lives in one place.', { columns: ['Customer ID', 'Name', 'Email'], rows: [['10', 'Ana', 'ana@new.example'], ['11', 'Ben', 'ben@mail.example']], mark: [0] }),
      at('', 'Orders point to customers', 'An order keeps only the ID. Changing an email is one update, and it can\'t disagree with itself.', { columns: ['Order', 'Customer ID', 'Item'], rows: [['1', '10', 'Lamp'], ['2', '11', 'Desk'], ['3', '10', 'Chair']], mark: [0, 2] }),
      at('', 'Join them when you need both', 'The price is a join on reads. Reporting databases often go the other way and repeat data on purpose.', { columns: ['Order', 'Name', 'Email', 'Item'], rows: [['1', 'Ana', 'ana@new.example', 'Lamp'], ['2', 'Ben', 'ben@mail.example', 'Desk'], ['3', 'Ana', 'ana@new.example', 'Chair']], wire: 'SELECT o.id, c.name, c.email, o.item\nFROM orders o JOIN customers c ON c.id = o.customer_id;' }),
    ]),
  },
  {
    id: 'scd', group: 'Data', keys: ['slowly-changing-dimension'],
    visual: scene('table', 'Keeping history when facts change', [], [
      at('', 'Ana lives in Paris', 'She buys a lamp in March, so it counts as a Paris sale.', { columns: ['Key', 'Customer', 'City', 'From', 'To'], rows: [['1', 'Ana', 'Paris', '2025-01-01', '']], mark: [0] }),
      at('', 'She moves. Overwrite?', 'Type 1 replaces the value. It\'s simple, but her March purchase now looks like a Rome sale. History has quietly changed.', { columns: ['Key', 'Customer', 'City', 'From', 'To'], rows: [['1', 'Ana', 'Rome', '2025-01-01', '']], mark: [0] }),
      at('', 'Or close the old row', 'Type 2 keeps it, and writes down when it stopped being true.', { columns: ['Key', 'Customer', 'City', 'From', 'To'], rows: [['1', 'Ana', 'Paris', '2025-01-01', '2025-06-30']], mark: [0] }),
      at('', 'And add a new one', 'Same customer, new key. The March sale still points to key 1, and new sales point to key 2.', { columns: ['Key', 'Customer', 'City', 'From', 'To'], rows: [['1', 'Ana', 'Paris', '2025-01-01', '2025-06-30'], ['2', 'Ana', 'Rome', '2025-07-01', '']], mark: [1] }),
    ]),
  },
  {
    id: 'mapreduce', group: 'Data', keys: ['mapreduce', 'cluster-computing-basics', 'what-is-cluster-computing', 'distributed-systems-basics', 'big-data-tools', 'spark', 'apache-spark'],
    visual: scene('graph', 'Counting words with many computers', [p('text', 'Huge file', 'file'), p('m1', 'Mapper 1', 'gear'), p('m2', 'Mapper 2', 'gear'), p('r1', 'Reducer A-M', 'box'), p('r2', 'Reducer N-Z', 'box'), p('out', 'Result', 'chart')], [
      s('text>m1 text>m2', 'Split', 'The file is too big for one machine, so each gets a piece.', { wire: 'piece 1: "cat sat cat"\npiece 2: "sat cat"' }),
      at('m1 m2', 'Map', 'Each machine works on its own piece at the same time and writes out simple pairs.', { wire: 'mapper 1: (cat,1) (sat,1) (cat,1)\nmapper 2: (sat,1) (cat,1)' }),
      s('m1>r1 m1>r2 m2>r1 m2>r2', 'Shuffle', 'All pairs for one word must meet on one machine. This is the slow part, because it crosses the network.', { wire: 'reducer A-M: cat -> 1, 1, 1\nreducer N-Z: sat -> 1, 1' }),
      at('r1 r2', 'Reduce', 'Each reducer adds up the words it owns.', { wire: 'cat: 3\nsat: 2' }),
      s('r1>out r2>out', 'Collect', 'If a machine dies, only its piece is redone. Spark builds on the same idea and keeps more in memory between steps.'),
    ], 'text>m1 text>m2 m1>r1 m1>r2 m2>r1 m2>r2 r1>out r2>out'),
  },
  {
    id: 'replication', group: 'Data', keys: ['data-replication', 'cap-theorem', 'scaling-databases'],
    visual: scene('graph', 'Copies, and what happens when they disagree', [p('app', 'App', 'laptop'), p('main', 'Primary', 'database'), p('r1', 'Replica 1', 'database'), p('r2', 'Replica 2', 'database')], [
      s('app>main', 'Writes go to the primary', 'One place decides the order of changes.'),
      s('main>r1 main>r2', 'Copy to the replicas', 'Usually a moment later. That gap is called replication lag.'),
      s('app>r1', 'Reads can go anywhere', 'Three machines now share the reading.'),
      s('app>r2', 'A stale read', 'Read before the copy arrives and you see the old value: "I just changed my name, why is it still wrong?"'),
      at('main r2', 'The network splits', 'Replica 2 can\'t reach the primary. If someone asks it a question, it has to choose.'),
      at('r2', 'Answer, or refuse?', 'Answer with possibly old data and you chose availability. Refuse until it\'s sure and you chose consistency. That\'s the CAP theorem, and it only bites during a split.'),
      s('main>r2', 'Healed', 'The replica catches up on what it missed.'),
    ], 'app>main main>r1 main>r2 app>r1 app>r2'),
  },
]

const ML: Exhibit[] = [
  { id: 'descent', group: 'Machine learning', keys: ['gradient-jacobian-hessian', 'derivatives-partial-derivatives', 'loss-functions', 'differential-calculus', 'calculus', 'training', 'linear-regression'], visual: sim('descent', 'Roll downhill with gradient descent') },
  { id: 'averages', group: 'Machine learning', keys: ['central-limit-theorem', 'probability-and-sampling', 'types-of-distribution', 'inferential-statistics', 'fitting-distributions'], visual: sim('averages', 'Watch averages form a bell curve') },
  { id: 'threshold', group: 'Machine learning', keys: ['precision', 'recall', 'confusion-matrix', 'f1-score', 'metrics-to-evaluate', 'accuracy', 'roc-auc', 'classification', 'logistic-regression', 'what-is-model-evaluation'], visual: sim('threshold', 'Trade precision for recall') },
  { id: 'clusters', group: 'Machine learning', keys: ['clustering', 'exclusive', 'unsupervised-learning'], visual: sim('clusters', 'Find groups with k-means') },
  {
    id: 'neural-net', group: 'Machine learning', keys: ['neural-network-nn-basics', 'forward-propagation', 'back-propagation', 'perceptron-multi-layer-perceptrons', 'deep-learning', 'fully-connected', 'chain-rule-of-derivation'],
    visual: scene('graph', 'One round of training a neural network', [p('in', 'Picture', 'file'), p('h1', 'Neuron 1', 'brain'), p('h2', 'Neuron 2', 'brain'), p('out', 'Guess', 'chart'), p('loss', 'Loss', 'search')], [
      s('in>h1 in>h2', 'Forward', 'The numbers in the picture go to every neuron in the next layer, each multiplied by a weight.'),
      at('h1 h2', 'Add up, then bend', 'Each neuron sums its inputs, adds a bias, and applies an activation function such as ReLU. Without that bend, stacked layers would act like a single one.', { wire: 'out = max(0, w1*x1 + w2*x2 + b)' }),
      s('h1>out h2>out', 'A guess', 'The last layer turns it into an answer: "cat, 30% sure".'),
      s('out>loss', 'How wrong?', 'It really was a cat. The loss turns that miss into one number, and lower is better.', { wire: 'loss = -log(0.30) = 1.20' }),
      s('loss>out out>h1 out>h2', 'Backward', 'Working back from the loss, the chain rule says how much each weight contributed to the mistake.'),
      at('h1 h2 out', 'Nudge every weight', 'Each weight moves a little in the direction that lowers the loss.', { wire: 'weight = weight - learning_rate * gradient' }),
      s('in>h1 in>h2 h1>out h2>out', 'Repeat', 'Same picture: "cat, 45% sure". Do this over many thousands of pictures and it learns.'),
    ], 'in>h1 in>h2 h1>out h2>out out>loss'),
  },
  {
    id: 'kfold', group: 'Machine learning', keys: ['k-fold-cross-validation', 'validation-techniques', 'train-test-data', 'loocv', 'model-selection'],
    visual: scene('table', 'Testing on data the model hasn\'t seen', [], [
      at('', 'Cut the data in four', 'Testing on the training data is like grading a student on questions they\'ve seen the answers to.', { columns: ['Round', 'Part 1', 'Part 2', 'Part 3', 'Part 4', 'Score'], rows: [['1', '', '', '', '', '']] }),
      at('', 'Round 1', 'Hold back part 1, learn from the rest, then test on part 1.', { columns: ['Round', 'Part 1', 'Part 2', 'Part 3', 'Part 4', 'Score'], rows: [['1', 'TEST', 'train', 'train', 'train', '81%']], mark: [0] }),
      at('', 'Round 2', 'Start over with a fresh model and hold back part 2.', { columns: ['Round', 'Part 1', 'Part 2', 'Part 3', 'Part 4', 'Score'], rows: [['1', 'TEST', 'train', 'train', 'train', '81%'], ['2', 'train', 'TEST', 'train', 'train', '77%']], mark: [1] }),
      at('', 'Rounds 3 and 4', 'Every row gets to be the test exactly once.', { columns: ['Round', 'Part 1', 'Part 2', 'Part 3', 'Part 4', 'Score'], rows: [['1', 'TEST', 'train', 'train', 'train', '81%'], ['2', 'train', 'TEST', 'train', 'train', '77%'], ['3', 'train', 'train', 'TEST', 'train', '84%'], ['4', 'train', 'train', 'train', 'TEST', '78%']], mark: [2, 3] }),
      at('', 'Average: 80%', 'The average is steadier than one lucky split, and the spread shows how much luck matters. Keep a final test set aside that no round ever touches.', { columns: ['Round', 'Part 1', 'Part 2', 'Part 3', 'Part 4', 'Score'], rows: [['1', 'TEST', 'train', 'train', 'train', '81%'], ['2', 'train', 'TEST', 'train', 'train', '77%'], ['3', 'train', 'train', 'TEST', 'train', '84%'], ['4', 'train', 'train', 'train', 'TEST', '78%'], ['Average', '', '', '', '', '80%']], mark: [4] }),
    ]),
  },
  {
    id: 'cleaning', group: 'Machine learning', keys: ['data-cleaning', 'preprocessing-techniques', 'feature-scaling-normalization', 'feature-engineering', 'machine-learning/scikit-learn/data-preparation'],
    visual: scene('table', 'From messy rows to something a model can use', [], [
      at('', 'As it arrived', 'Real data is untidy. Look for what\'s missing, repeated, or written in different ways.', { columns: ['Name', 'Age', 'City', 'Income'], rows: [['Ana', '34', 'Paris', '40000'], ['Ben', '', 'paris', '52000'], ['Ana', '34', 'Paris', '40000'], ['Cy', '29', 'Rome', '61000']] }),
      at('', 'Drop the repeat', 'Ana was counted twice, which would give her extra say.', { columns: ['Name', 'Age', 'City', 'Income'], rows: [['Ana', '34', 'Paris', '40000'], ['Ben', '', 'paris', '52000'], ['Cy', '29', 'Rome', '61000']], mark: [0] }),
      at('', 'Fill the gap', 'Ben\'s age is missing. The median of the others, 31.5, is a common choice. Note that you guessed.', { columns: ['Name', 'Age', 'City', 'Income', 'Age guessed'], rows: [['Ana', '34', 'Paris', '40000', 'no'], ['Ben', '31.5', 'paris', '52000', 'yes'], ['Cy', '29', 'Rome', '61000', 'no']], mark: [1] }),
      at('', 'Turn words into numbers', 'After fixing "paris", each city becomes its own yes or no column. This is one-hot encoding.', { columns: ['Age', 'Paris', 'Rome', 'Income'], rows: [['34', '1', '0', '40000'], ['31.5', '1', '0', '52000'], ['29', '0', '1', '61000']] }),
      at('', 'Put them on one scale', 'Income is thousands of times bigger than age and could drown it out. Here each column runs from 0 to 1.', { columns: ['Age', 'Paris', 'Rome', 'Income'], rows: [['1.00', '1', '0', '0.00'], ['0.50', '1', '0', '0.57'], ['0.00', '0', '1', '1.00']] }),
      at('', 'Learn the rules from training data only', 'Work out the median and the scale from the training rows, then apply those same numbers to the test rows. Otherwise the test leaks into training.', { columns: ['Age', 'Paris', 'Rome', 'Income'], rows: [['1.00', '1', '0', '0.00'], ['0.50', '1', '0', '0.57'], ['0.00', '0', '1', '1.00']] }),
    ]),
  },
]

const AI: Exhibit[] = [
  { id: 'sampling', group: 'AI and agents', keys: ['temperature', 'top-k', 'top-p', 'sampling-parameters', 'how-llms-work', 'inference', 'llms', 'large-language-model-llm'], visual: sim('sampling', 'Choose the next word') },
  { id: 'embeddings', group: 'AI and agents', keys: ['embeddings', 'embedding', 'semantic-search', 'vectors', 'vector-search', 'vector-dbs', 'performing-similarity-search', 'embedding-models', 'k-nearest-neighbors-knn', 'recommendation-systems'], visual: sim('embeddings', 'Search by meaning') },
  {
    id: 'tokens', group: 'AI and agents', keys: ['tokens', 'tokenization', 'token-pricing'],
    visual: scene('table', 'What a model sees instead of words', [], [
      at('', 'Your text', 'You type a sentence. Models work with numbers, so it has to be cut up first.', { columns: ['Text'], rows: [['Unbelievable pizza!']] }),
      at('', 'Cut into tokens', 'Common words stay whole. Rarer ones split into pieces the model has seen often. The exact cuts and numbers differ per model; these are made up.', { columns: ['Token'], rows: [['Un'], ['believ'], ['able'], [' pizza'], ['!']], mark: [0, 1, 2] }),
      at('', 'Look up a number for each', 'Each token has a fixed ID in the model\'s vocabulary.', { columns: ['Token', 'ID'], rows: [['Un', '1844'], ['believ', '30289'], ['able', '481'], [' pizza', '23317'], ['!', '0']] }),
      at('', 'Then a list of numbers', 'Every ID becomes a long vector that carries meaning. This is what the model computes with.', { columns: ['Token', 'ID', 'Vector'], rows: [['Un', '1844', '0.12, -0.80, ...'], ['believ', '30289', '0.55, 0.07, ...'], ['able', '481', '-0.31, 0.44, ...'], [' pizza', '23317', '0.91, 0.38, ...'], ['!', '0', '0.02, -0.15, ...']] }),
      at('', 'Why you should care', 'Price and limits are counted in tokens, not words: 2 words here, 5 tokens. It\'s also why models can stumble when asked to count letters.', { columns: ['You see', 'The model sees'], rows: [['2 words and a mark', '5 tokens']], mark: [0] }),
    ]),
  },
  {
    id: 'rag', group: 'AI and agents', keys: ['rags', 'retrieval-process', 'indexing-embeddings', 'chunking', 'generation', 'manual-implementation', 'rag-use-cases'],
    visual: scene('graph', 'Answering from your own documents', [p('docs', 'Your documents', 'file'), p('q', 'Question', 'user'), p('emb', 'Embedding model', 'gear'), p('db', 'Vector database', 'database'), p('llm', 'AI model', 'brain')], [
      s('docs>emb', 'Chunk and embed', 'Ahead of time, cut documents into passages and turn each into a vector that captures its meaning.'),
      s('emb>db', 'Store', 'Save every vector next to its passage. This is done once, and again when documents change.'),
      s('q>emb', '"Can I return shoes?"', 'Now someone asks. The question goes through the same embedding model.'),
      s('emb>db', 'Search', 'Find the passages whose vectors are closest. "Refund policy for footwear" matches although it shares no words with the question.'),
      s('db>llm q>llm', 'Build the prompt', 'The best few passages and the question go to the model together.', { wire: 'Answer using only these passages.\n\n[1] Footwear can be refunded within 30 days...\n[2] Refunds go back to the original card...\n\nQuestion: Can I return shoes?' }),
      at('llm', 'Answer with sources', '"Yes, within 30 days [1]." The model didn\'t memorise your policy; it just read it.'),
      at('db', 'When it goes wrong', 'Look at search first. If the right passage was never found, no model can answer from it.'),
    ], 'docs>emb emb>db q>emb db>llm q>llm'),
  },
  {
    id: 'agent-loop', group: 'AI and agents', keys: ['agentic-loop', 'ai-agents', 'react-prompting', 'ai-agents/react', 'ai-engineer/prompting-techniques/react', 'reason', 'act', 'observe', 'agent-architectures', 'loop-control-limits', 'workflows-vs-agents'],
    visual: scene('graph', 'The loop every agent runs', [p('goal', 'Your goal', 'user'), p('think', 'Think', 'brain'), p('act', 'Use a tool', 'wrench'), p('see', 'Look at the result', 'search'), p('done', 'Answer', 'mail')], [
      s('goal>think', '"Why is the site slow?"', 'You give a goal, not a list of steps.'),
      s('think>act', 'Decide what to do', 'The model picks the next action itself: "check the response times".'),
      s('act>see', 'Run it', 'Your code, not the model, actually runs the tool.', { wire: 'get_metrics(page="/checkout")\n-> average 4.2 s, was 0.6 s yesterday' }),
      s('see>think', 'Feed it back', 'The result joins the conversation. That\'s how it knows more than it did a moment ago.'),
      s('think>act act>see', 'Go round again', '"Something changed yesterday, so look at the releases." This wasn\'t planned in advance.', { wire: 'list_releases(since="yesterday")\n-> 14:05  "add stock lookup to checkout"' }),
      s('see>think', 'Is that enough?', 'Each time round, the model asks itself whether the goal is met.'),
      s('think>done', 'Finish', '"The 14:05 release added a slow lookup." Always set a limit on rounds and cost, because a confused agent can loop forever.'),
    ], 'goal>think think>act act>see see>think think>done'),
  },
  {
    id: 'tools', group: 'AI and agents', keys: ['function-calling', 'tool-definition', 'tool-results-errors', 'parallel-tool-calls', 'ai-agents/what-s-in-the-harness/tools', 'structured-output', 'structured-outputs'],
    visual: scene('sequence', 'How a model uses a tool', [p('you', 'User', 'user'), p('app', 'Your code', 'code'), p('ai', 'AI model', 'brain'), p('api', 'Weather API', 'cloud')], [
      s('you>app', '"Umbrella in Oslo?"', 'The model can\'t look outside. It needs your code to.'),
      s('app>ai', 'Question + tool list', 'You describe the tools you have. A clear description matters: it\'s all the model has to go on.', { wire: '{\n  "name": "get_weather",\n  "description": "Current weather for a city",\n  "input_schema": {\n    "type": "object",\n    "properties": { "city": { "type": "string" } },\n    "required": ["city"]\n  }\n}' }),
      s('ai>app', 'Please run get_weather', 'The model doesn\'t run anything. It replies with a request, and waits.', { wire: '{"name": "get_weather", "input": {"city": "Oslo"}}' }),
      s('app>app', 'Check it', 'Validate the input, and decide whether this is allowed. This is your safety gate.'),
      s('app>api', 'GET /weather?city=Oslo', 'Your code makes the real call, with your keys. The model never sees them.'),
      s('api>app', 'Rain, 6 °C', 'If it fails, send the error text back too. Models are good at trying another way.'),
      s('app>ai', 'Tool result', 'You add the result to the conversation and call the model again.'),
      s('ai>app', '"Yes, it is raining"', 'Now it can answer in words.'),
      s('app>you', '"Yes, it is raining"', 'One question, two trips to the model. Every extra tool round adds time and tokens.'),
    ]),
  },
  {
    id: 'mcp', group: 'AI and agents', keys: ['mcp', 'mcp-host', 'mcp-hosts', 'mcp-client', 'mcp-server', 'mcp-servers', 'data-layer', 'server-primitives', 'building-an-mcp-server', 'building-an-mcp-client', 'creating-mcp-servers'],
    visual: scene('sequence', 'How MCP plugs tools into an AI app', [p('ai', 'AI model', 'brain'), p('host', 'AI app (host + client)', 'laptop'), p('mcp', 'MCP server', 'wrench'), p('svc', 'Your calendar', 'database')], [
      s('host>mcp', 'initialize', 'The app starts a client for each server. They agree on a protocol version and what each side supports.', { wire: '{"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {...}}' }),
      s('host>mcp', 'tools/list', 'The app asks what\'s on offer. It needs no code written for this particular server.', { wire: '{"jsonrpc": "2.0", "id": 2, "method": "tools/list"}' }),
      s('mcp>host', 'find_events', 'Each tool comes with a name, a description and the input it expects.', { wire: '{"jsonrpc": "2.0", "id": 2, "result": {"tools": [{\n  "name": "find_events",\n  "description": "Events on a given day",\n  "inputSchema": {...}\n}]}}' }),
      s('host>ai', 'Question + tools', '"Am I free on Friday?" The app passes the tools to the model like any others.'),
      s('ai>host', 'Use find_events', 'The model asks. It has no idea MCP is involved.'),
      s('host>mcp', 'tools/call', 'The app can ask you for permission first, then sends the call.', { wire: '{"jsonrpc": "2.0", "id": 3, "method": "tools/call",\n "params": {"name": "find_events", "arguments": {"day": "2026-01-09"}}}' }),
      s('mcp>svc', 'Look it up', 'The server knows how to talk to the calendar, so the app doesn\'t have to.'),
      s('mcp>host', 'Dentist, 10:00', 'The answer comes back in the standard shape.'),
      s('host>ai', 'Tool result', 'The model can now say "free after the dentist". The same server works in any app that speaks MCP.'),
    ]),
  },
  {
    id: 'agents-team', group: 'AI and agents', keys: ['multi-agents', 'orchestrator-workers', 'handoffs', 'parallelization', 'planner-executor', 'context-isolation', 'multi-agent-context-sharing'],
    visual: scene('graph', 'One agent leads, others help', [p('you', 'You', 'user'), p('lead', 'Lead agent', 'brain'), p('a', 'Prices agent', 'bot'), p('b', 'Reviews agent', 'bot'), p('c', 'Specs agent', 'bot'), p('sum', 'Report', 'file')], [
      s('you>lead', '"Compare these laptops"', 'A question with separate parts that don\'t depend on each other.'),
      s('lead>a lead>b lead>c', 'Split the work', 'The lead writes a clear brief for each helper. They haven\'t seen your conversation, so the brief is all they know.'),
      at('a b c', 'Work side by side', 'Each has its own clean context. One reading 40 reviews doesn\'t crowd out the others.'),
      s('a>lead b>lead c>lead', 'Send back summaries', 'Only the findings return, not everything they read.'),
      s('lead>sum', 'Put it together', 'The lead spots gaps and disagreements, then writes one answer.'),
      at('lead', 'Is it worth it?', 'Several agents use many times the tokens of one. For steps that depend on each other, a single agent is usually better.'),
    ], 'you>lead lead>a lead>b lead>c lead>sum'),
  },
  {
    id: 'context', group: 'AI and agents', keys: ['context-window', 'context-windows', 'ai-engineer/core-llm-elements/context', 'context-engineering', 'context-compaction', 'compaction', 'context-rot', 'prompt-caching', 'prompt-context', 'memory-context', 'state-historical-context'],
    visual: scene('stack', 'What fills a context window', [
      p('sys', 'Instructions', 'gear', 'Who the model is and the rules'), p('tools', 'Tool descriptions', 'wrench', 'Everything it can call'), p('docs', 'Documents', 'file', 'What you looked up for this question'),
      p('hist', 'Conversation so far', 'queue', 'Every message and tool result'), p('new', 'The new message', 'user', 'What was just asked'), p('room', 'Room for the reply', 'box', 'The answer has to fit too'),
    ], [
      at('sys tools docs hist new', 'All of it, every time', 'Models remember nothing between calls. Your app sends the whole stack again with each message.'),
      at('hist', 'This part grows', 'Long chats and big tool results take over. More tokens means slower and more expensive.'),
      at('room', 'The limit is shared', 'Input and reply share one window. When it\'s full, something has to go.'),
      at('docs hist', 'Full isn\'t the goal', 'Even within the limit, details get missed among a lot of clutter. Send what helps and leave out the rest.'),
      at('hist', 'Compact it', 'Replace old messages with a short summary: decisions made, what\'s still open, names that matter.'),
      at('sys tools', 'Keep the top steady', 'If the start is identical each time, prompt caching can reuse it and cost less. So put things that change at the end.'),
    ]),
  },
]

export const EXHIBITS: Exhibit[] = [...WEB, ...SECURITY, ...SYSTEMS, ...DATA, ...ML, ...AI]

const byKey = new Map(EXHIBITS.flatMap((e) => e.keys.map((k) => [k, e.visual] as const)))
export const exhibitFor = (conceptKey: string): Visual | null => byKey.get(conceptKey) ?? null
