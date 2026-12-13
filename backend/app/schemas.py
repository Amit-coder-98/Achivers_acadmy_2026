from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, StrictInt, model_validator


class Input(BaseModel):
    model_config = ConfigDict(extra='forbid', str_strip_whitespace=True)


class Login(Input):
    model_config = ConfigDict(extra='forbid')
    username: str = Field(min_length=3, max_length=80)
    password: str = Field(min_length=1, max_length=200)


class PasswordChange(Input):
    model_config = ConfigDict(extra='forbid')
    currentPassword: str = Field(min_length=1, max_length=200)
    newPassword: str = Field(min_length=12, max_length=200)


class Enrollment(Input):
    operationId: str = Field(min_length=8, max_length=80)
    name: str = Field(min_length=2, max_length=80)
    username: str = Field(pattern=r'^[a-zA-Z0-9._-]{3,40}$')
    password: str | None = Field(default=None, min_length=12, max_length=200, repr=False, exclude=True)
    expires: str
    amount: float = Field(gt=0, le=100000)
    method: Literal['UPI', 'Cash', 'Bank transfer'] = 'UPI'
    verified: Literal[True]


class Renewal(Input):
    operationId: str = Field(min_length=8, max_length=80)
    expires: str
    amount: float = Field(gt=0, le=100000)
    method: Literal['UPI', 'Cash', 'Bank transfer'] = 'UPI'
    verified: Literal[True]


class StudentUpdate(Input):
    name: str | None = Field(default=None, min_length=2, max_length=80)
    status: Literal['Active', 'Suspended'] | None = None


class PaymentInput(Input):
    operationId: str = Field(min_length=8, max_length=80)
    studentId: str
    amount: float = Field(gt=0, le=100000)
    method: Literal['UPI', 'Cash', 'Bank transfer']
    paid: str
    reference: str = Field(default='', max_length=80)
    verified: Literal[True]


class QuestionInput(Input):
    subject: Literal['CA', 'POL', 'HIS', 'GEO', 'ECO', 'GS1', 'GS2', 'MAT']
    topic: str = Field(min_length=2, max_length=100)
    question: str = Field(min_length=10, max_length=2000)
    options: list[str] = Field(min_length=4, max_length=4)
    answer: int = Field(ge=0, le=3, strict=True)
    explanation: str = Field(min_length=5, max_length=3000)
    source: str = Field(default='Teacher authored', max_length=300)
    reviewed: bool = False

    @model_validator(mode='after')
    def distinct_options(self):
        self.options = [value.strip() for value in self.options]
        if any(not value or len(value) > 500 for value in self.options) or len({value.casefold() for value in self.options}) != 4:
            raise ValueError('Provide four distinct, non-empty options of at most 500 characters.')
        return self


class AnswerSave(Input):
    revision: int = Field(ge=0)
    answers: dict[str, StrictInt | None] = Field(default_factory=dict, max_length=100)
    marked: list[str] = Field(default_factory=list, max_length=100)
    current: int = Field(default=0, ge=0, le=99)
    visited: list[str] = Field(default_factory=list, max_length=100)

    @model_validator(mode='after')
    def validate_answers(self):
        if any(value is not None and (type(value) is not int or value < 0 or value > 3) for value in self.answers.values()):
            raise ValueError('Answers must be option indices from 0 to 3, or null.')
        return self


class TestUpdate(Input):
    questionIds: list[str] = Field(min_length=1, max_length=100)
    durationSeconds: int = Field(default=3600, ge=60, le=3600)


class CSVImport(Input):
    csv: str = Field(min_length=1, max_length=900000)
    preview: bool = True
