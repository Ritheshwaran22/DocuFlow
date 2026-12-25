# AWS Lambda container image deployment (supports larger dependency sets cleanly)
FROM public.ecr.aws/lambda/python:3.11

COPY requirements.txt ${LAMBDA_TASK_ROOT}/requirements.txt
RUN pip install --no-cache-dir -r ${LAMBDA_TASK_ROOT}/requirements.txt

COPY schema.py handler.py ${LAMBDA_TASK_ROOT}/

CMD ["handler.lambda_handler"]
