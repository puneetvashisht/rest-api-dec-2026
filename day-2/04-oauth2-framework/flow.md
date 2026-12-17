Client                       Authorization Server             Resource Server
  |                                  |                              |
  | 1. Generate verifier/challenge  |                              |
  |    and random state             |                              |
  |                                  |                              |
  | 2. GET /oauth/authorize          |                              |
  |    - challenge                   |                              |
  |    - state                       |                              |
  |    - scopes                      |                              |
  |--------------------------------->|                              |
  |                                  |                              |
  | 3. Authorization code + state    |                              |
  |<---------------------------------|                              |
  |                                  |                              |
  | 4. POST /oauth/token             |                              |
  |    - authorization code          |                              |
  |    - code_verifier               |                              |
  |    - client credentials          |                              |
  |--------------------------------->|                              |
  |                                  |                              |
  | 5. Access token + refresh token  |                              |
  |<---------------------------------|                              |
  |                                  |                              |
  | 6. GET /api/v1/orders            |                              |
  |    Authorization: Bearer token   |                              |
  |----------------------------------------------------------------->|
  |                                  |                              |
  | 7. Protected orders response     |                              |
  |<-----------------------------------------------------------------|








  Client                       Authorization Server             Resource Server
  |                                  |                              |
  | 1. Generate verifier/challenge  |                              |
  |    and random state             |                              |
  |                                  |                              |
  | 2. GET /oauth/authorize          |                              |
  |    - challenge                   |                              |
  |    - state                       |                              |
  |    - scopes                      |                              |
  |--------------------------------->|                              |
  |                                  |                              |
  | 3. Authorization code + state    |                              |
  |<---------------------------------|                              |
  |                                  |                              |
  | 4. POST /oauth/token             |                              |
  |    - authorization code          |                              |
  |    - code_verifier               |                              |
  |    - client credentials          |                              |
  |--------------------------------->|                              |
  |                                  |                              |
  | 5. Access token + refresh token  |                              |
  |<---------------------------------|                              |
  |                                  |                              |
  | 6. GET /api/v1/orders            |                              |
  |    Authorization: Bearer token   |                              |
  |----------------------------------------------------------------->|
  |                                  |                              |
  | 7. Protected orders response     |                              |
  |<-----------------------------------------------------------------|