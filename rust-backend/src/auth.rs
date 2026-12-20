use actix_web::{dev::Payload, error::ErrorUnauthorized, Error, FromRequest, HttpRequest};
use jsonwebtoken::{decode, DecodingKey, Validation};
use serde::{Deserialize, Serialize};
use std::future::{ready, Ready};

use crate::AppState;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Role {
    SuperAdmin,
    Admin,
    Parent,
    User,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Claims {
    pub sub: i32,
    pub uid: String,
    pub email: String,
    pub role: Role,
    pub exp: usize,
}

pub struct AuthUser(pub Claims);

impl FromRequest for AuthUser {
    type Error = Error;
    type Future = Ready<Result<Self, Self::Error>>;

    fn from_request(req: &HttpRequest, _payload: &mut Payload) -> Self::Future {
        let Some(state) = req.app_data::<actix_web::web::Data<AppState>>() else {
            return ready(Err(ErrorUnauthorized("Server configuration unavailable")));
        };

        let Some(header_val) = req.headers().get("Authorization").and_then(|v| v.to_str().ok())
        else {
            return ready(Err(ErrorUnauthorized("Missing Authorization header")));
        };

        let Some(token) = header_val.strip_prefix("Bearer ").map(str::trim) else {
            return ready(Err(ErrorUnauthorized("Invalid Bearer token format")));
        };

        match decode::<Claims>(
            token,
            &DecodingKey::from_secret(state.jwt_secret.as_bytes()),
            &Validation::default(),
        ) {
            Ok(data) => ready(Ok(AuthUser(data.claims))),
            Err(_) => ready(Err(ErrorUnauthorized("Invalid or expired session token"))),
        }
    }
}

pub fn is_admin(role: &Role) -> bool {
    matches!(role, Role::SuperAdmin | Role::Admin)
}

pub fn is_super_admin(role: &Role) -> bool {
    matches!(role, Role::SuperAdmin)
}
