"""AWS client factories relying on the standard boto3 credential chain."""

from __future__ import annotations

from typing import Any

import boto3
from botocore.config import Config
from fastapi import Depends

from .config import Settings, get_settings

_BOTO_CONFIG = Config(
    retries={"max_attempts": 3, "mode": "standard"},
    connect_timeout=5,
    read_timeout=30,
)


def get_s3_client(settings: Settings = Depends(get_settings)) -> Any:
    """Create a boto3 S3 client using IAM role / default credential resolution."""
    return boto3.client("s3", region_name=settings.aws_region, config=_BOTO_CONFIG)


def get_dynamodb_resource(settings: Settings = Depends(get_settings)) -> Any:
    """Create a boto3 DynamoDB resource using IAM role / default credential resolution."""
    return boto3.resource("dynamodb", region_name=settings.aws_region, config=_BOTO_CONFIG)
