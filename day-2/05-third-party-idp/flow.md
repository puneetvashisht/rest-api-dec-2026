Browser / Client             Our Express App          Google Mock IdP
       |                           |                        |
       | GET /auth/google          |                        |
       |-------------------------->|                        |
       |                           | Generate state         |
       |                           | Build authorization URL |
       |                           |                        |
       | 302 Redirect              |                        |
       |---------------------------------------------------->|
       |                           |                        |
       | Show consent + approve    |                        |
       |                           |                        |
       | 302 Redirect callback     |                        |
       | code + state              |                        |
       |-------------------------->|                        |
       |                           |                        |
       |                           | Validate state         |
       |                           |                        |
       |                           | POST /google/token     |
       |                           | code + credentials     |
       |                           |-----------------------→|
       |                           |                        |
       |                           | Google access token    |
       |                           |<-----------------------|
       |                           |                        |
       |                           | GET /google/userinfo   |
       |                           | Authorization: Bearer  |
       |                           |-----------------------→|
       |                           |                        |
       |                           | Google profile         |
       |                           |<-----------------------|
       |                           |                        |
       |                           | Upsert local user      |
       |                           | Issue application JWT  |
       |                           |                        |
       | Application user + JWT    |                        |
       |<--------------------------|                        |




Client                    Our Express App                 GitHub Mock IdP
  |                              |                              |
  | GET /auth/github             |                              |
  |----------------------------->|                              |
  |                              | Generate state               |
  |                              | Redirect with requested scopes |
  |------------------------------------------------------------>|
  |                              |                              |
  | User approves                |                              |
  | Redirect code + state        |                              |
  |----------------------------->|                              |
  |                              |                              |
  |                              | Validate state               |
  |                              | POST token exchange          |
  |                              |-----------------------------→|
  |                              | GitHub access token          |
  |                              |<-----------------------------|
  |                              |                              |
  |                              | GET /github/user             |
  |                              | Authorization: Bearer        |
  |                              |-----------------------------→|
  |                              | GitHub profile               |
  |                              |<-----------------------------|
  |                              |                              |
  |                              | Upsert github:<id>           |
  |                              | Issue application JWT        |
  |                              |                              |
  | User + application JWT       |                              |
  |<-----------------------------|                              |       