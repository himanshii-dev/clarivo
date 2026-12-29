from __future__ import annotations

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.exceptions import ConflictError, UnauthorizedError
from app.core.security import create_access_token, hash_password, verify_password
from app.database.session import get_db
from app.models.models import User, UserActivity, UserProfile
from app.schemas.schemas import (
    AuthResponse,
    LoginRequest,
    ProfileUpdateRequest,
    SignupRequest,
    UserResponse,
)

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/signup", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def signup(payload: SignupRequest, db: Session = Depends(get_db)) -> AuthResponse:
    email = payload.email.lower().strip()
    existing = db.query(User).filter(User.email == email).first()
    if existing:
        raise ConflictError("An account with this email already exists.")

    user = User(
        email=email,
        full_name=payload.full_name.strip(),
        password_hash=hash_password(payload.password),
    )
    db.add(user)
    db.flush()

    profile = UserProfile(user_id=user.id)
    db.add(profile)
    db.add(UserActivity(user_id=user.id, action_type="account_created", metadata_json={}))
    db.commit()
    db.refresh(user)

    token = create_access_token(subject=user.id, email=user.email)
    return AuthResponse(access_token=token, user=UserResponse.model_validate(user))


@router.post("/login", response_model=AuthResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> AuthResponse:
    email = payload.email.lower().strip()
    user = db.query(User).filter(User.email == email).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise UnauthorizedError("Invalid email or password.")
    if not user.is_active:
        raise UnauthorizedError("This account is disabled.")

    db.add(UserActivity(user_id=user.id, action_type="login", metadata_json={}))
    db.commit()
    db.refresh(user)

    token = create_access_token(subject=user.id, email=user.email)
    return AuthResponse(access_token=token, user=UserResponse.model_validate(user))


@router.post("/logout")
def logout(current_user: User = Depends(get_current_user)) -> dict:
    # Stateless JWT logout; client clears token. Server returns confirmation.
    return {"message": "Signed out successfully."}


@router.get("/me", response_model=UserResponse)
def me(current_user: User = Depends(get_current_user)) -> UserResponse:
    return UserResponse.model_validate(current_user)


@router.patch("/me", response_model=UserResponse)
def update_profile(
    payload: ProfileUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserResponse:
    if payload.full_name is not None:
        current_user.full_name = payload.full_name.strip()

    profile = current_user.profile
    if not profile:
        profile = UserProfile(user_id=current_user.id)
        db.add(profile)
        db.flush()

    if payload.bio is not None:
        profile.bio = payload.bio.strip()
    if payload.role is not None:
        profile.role = payload.role.strip()
    if payload.preferred_difficulty is not None:
        profile.preferred_difficulty = payload.preferred_difficulty
    if payload.preferred_summary_style is not None:
        profile.preferred_summary_style = payload.preferred_summary_style
    if payload.default_top_k is not None:
        profile.default_top_k = payload.default_top_k

    db.commit()
    db.refresh(current_user)
    return UserResponse.model_validate(current_user)
